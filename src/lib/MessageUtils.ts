import * as fs from 'fs';
import * as path from 'path';
import * as xpr from './XprUtils';
import { getSimulationDirectory } from './XsimScripts';

/*
 * Reads the messages of vivado for the "Messages" view, which is built like the messages window of the vivado GUI.
 *
 * Vivado writes the messages of every run step into a message database (e.g. <run>/vivado.pb for a synthesis or
 * <run>/opt_design.pb for a step of an implementation), the vivado GUI reads its messages from these files. The databases
 * are protocol buffers without published schema, the fields used here were identified in the databases of vivado 2026.1:
 *
 *   Database: field 1 = message (repeated)
 *   Message:  field 1 = format with %s for the arguments, 2 = severity, 3 = index of the message in its library,
 *             5 = library that created the message, 6 = argument (repeated), 11 = number of the message ID (e.g. "8-638")
 *   Argument: field 1 = value, 2 = type (1 = file, 2 = line), 3 = absolute path of a file
 *
 * The name of a message ID ("Synth" in "[Synth 8-638]") isn't stored in the database, it is read from the log that is
 * written together with the database (e.g. runme.log of a run).
 *
 * This file must not import vscode, so it can be tested without a running instance of vs code.
 */

export type messageSeverity = 'error' | 'criticalWarning' | 'warning' | 'info' | 'status';

/** A file referenced by a message, shown as link */
export interface messageLink {
    /** Text of the link, e.g. "src/top.vhd:12" */
    text: string;
    /** Absolute path of the file */
    file: string;
    /** Referenced line (starting at 1), undefined if the message references the whole file */
    line: number | undefined;
}

/** A part of the text of a message: plain text or a link to a file */
export type messagePart = string | messageLink;

export interface vivadoMessage {
    severity: messageSeverity;
    /** ID of the message as written in the log (e.g. "Synth 8-638"), undefined if the message has no ID */
    id: string | undefined;
    parts: messagePart[];
}

/** A message as stored in a message database */
export interface databaseMessage {
    /** Severity code of the database, see DATABASE_SEVERITIES */
    severity: number;
    /** Library that created the message, e.g. "oasys" for the messages of the synthesis */
    library: string;
    /** Number of the message ID, e.g. "8-638", empty for messages of tcl scripts and plain output */
    number: string;
    /** Index of the message in its library, the ID of messages of tcl scripts is the library and the index (e.g. "runtcl-6") */
    index: string;
    /** Text of the message with %s for the arguments */
    format: string;
    arguments: databaseArgument[];
}

export interface databaseArgument {
    value: string;
    /** Type of the argument, see ARGUMENT_TYPE_FILE and ARGUMENT_TYPE_LINE */
    type: number;
    /** Absolute path of a file argument, if vivado stored it */
    path: string | undefined;
}

/** The log of a message group, opened by "Open Log" */
export interface messageLog {
    file: string;
    /** Start of the line shown when the log is opened (e.g. "Command: opt_design" for a step of an implementation) */
    search: string | undefined;
    /** Occurrence of the searched line, steps can use the same command (e.g. phys_opt_design after placing and routing) */
    occurrence: number;
}

/** A file containing messages and the group of its messages in the message tree */
export interface messageSource {
    /** Labels of the groups from the category to the group of the messages, e.g. ['Synthesis', 'synth_1'] */
    path: string[];
    /** Message database (.pb) or log file (.log, see parseLogMessages) */
    file: string;
    /** Log written together with the file, used for the names of the message IDs and opened by "Open Log" */
    log: messageLog | undefined;
}

/** A group of the message tree: a category (e.g. "Synthesis"), a run or a step */
export interface messageGroup {
    /** Unique key of the group, the labels from the category to the group */
    key: string;
    label: string;
    /** Files the messages were read from */
    files: string[];
    /** Time of the last change of the files (milliseconds since 1970), 0 for categories */
    time: number;
    log: messageLog | undefined;
    groups: messageGroup[];
    messages: vivadoMessage[];
}

/** Vivado sessions started by the extension in the terminal, their messages are stored in the cache folder of the project */
export type vivadoSession = 'compile' | 'analysis';

export type sessionFiles = {
    /** Message database written by vivado (option -messageDb) */
    messageDb: string;
    /** Log written by vivado (option -log) */
    log: string;
}

// Severities of the message databases, other codes are skipped (1 = end of the database, 10 and 12 = plain output and run times)
const DATABASE_SEVERITIES: { [code: number]: messageSeverity } = { 4: 'status', 5: 'info', 6: 'warning', 7: 'criticalWarning', 8: 'error' };
const STATUS_CODE: number = 4;

const ARGUMENT_TYPE_FILE: number = 1;
const ARGUMENT_TYPE_LINE: number = 2;

// Names of the message IDs of the libraries, used if the log doesn't contain a message of the library
const LIBRARY_NAMES: { [library: string]: string } = {
    'common': 'Common',
    'constraints': 'Constraints',
    'coregen': 'IP_Flow',
    'designutils': 'Designutils',
    'device': 'Device',
    'drc': 'DRC',
    'filemgmt': 'filemgmt',
    'fpga_compilertcl': 'Vivado_Tcl',
    'oasys': 'Synth',
    'opt': 'Opt',
    'placeflow': 'Place',
    'planAhead': 'Vivado',
    'power': 'Power',
    'project': 'Project',
    'projectvivado': 'Project',
    'pwropt': 'Pwropt',
    'route': 'Route',
    'routeflow': 'Route',
    'simulator': 'XSIM',
    'timing': 'Timing',
    'xsimverific': 'VRFC'
};

// Message IDs in a log, e.g. "INFO: [Synth 8-638] synthesizing module 'top'"
const LOG_MESSAGE_ID: RegExp = /^(?:INFO|WARNING|CRITICAL WARNING|ERROR): \[([^[\]]+?) (\d+-\d+)\]/gm;

// Messages in a log, references to files are written at the end: "ERROR: [VRFC 10-2989] 'b' is not declared [C:/src/tb.vhd:10]"
const LOG_MESSAGE_FORMAT: RegExp = /^(INFO|WARNING|CRITICAL WARNING|ERROR): (?:\[([^[\]]+)\] )?(.*)$/;
const LOG_FILE_REFERENCE: RegExp = /^(.*?)\s*\[([^[\]]+?):(\d+)\]$/;
const LOG_SEVERITIES: { [prefix: string]: messageSeverity } = { 'INFO': 'info', 'WARNING': 'warning', 'CRITICAL WARNING': 'criticalWarning', 'ERROR': 'error' };

// Messages of report and assert statements in the simulation log, followed by the time and the process of the statement
const REPORT_FORMAT: RegExp = /^(Note|Warning|Error|Failure|FATAL_ERROR): (.*)$/;
const REPORT_LOCATION_FORMAT: RegExp = /^Time: (.+?)\s+Iteration: \d+\s+Process: (\S+)(?:\s+File: (.+?))?\s*$/;
const REPORT_SEVERITIES: { [prefix: string]: messageSeverity } = { 'Note': 'info', 'Warning': 'warning', 'Error': 'error', 'Failure': 'error', 'FATAL_ERROR': 'error' };

// Steps of an implementation run: message database, label in the tree and command of the step in the log
const IMPLEMENTATION_STEPS: [string, string, string][] = [
    ['init_design', 'Design Initialization', 'link_design'],
    ['opt_design', 'Opt Design', 'opt_design'],
    ['power_opt_design', 'Power Opt Design', 'power_opt_design'],
    ['place_design', 'Place Design', 'place_design'],
    ['post_place_power_opt_design', 'Post-Place Power Opt Design', 'power_opt_design'],
    ['phys_opt_design', 'Post-Place Phys Opt Design', 'phys_opt_design'],
    ['route_design', 'Route Design', 'route_design'],
    ['post_route_phys_opt_design', 'Post-Route Phys Opt Design', 'phys_opt_design'],
    ['write_bitstream', 'Write Bitstream', 'write_bitstream'],
    ['write_device_image', 'Write Device Image', 'write_device_image']
];

// Steps of a simulation: label in the tree, message database (or log) and log of the tool
const SIMULATION_STEPS: [string, string, string][] = [
    ['Compile', 'xvlog.pb', 'xvlog.log'],
    ['Compile', 'xvhdl.pb', 'xvhdl.log'],
    ['Compile', 'xsc.pb', 'xsc.log'],
    ['Elaborate', 'xelab.pb', 'elaborate.log'],
    ['Simulate', 'simulate.log', 'simulate.log']
];

type protobufField = {
    field: number;
    /** Value of a varint field */
    number: number | undefined;
    /** Value of a length-delimited field (string or embedded message) */
    bytes: Buffer | undefined;
}

/**
 * @brief Reads the fields of a protocol buffer message. Reading stops at the first incomplete field (e.g. at the end of a
 * database that is still written by vivado), fields with fixed size aren't used by vivado messages and are skipped.
 *
 * @param data The encoded message
 *
 * @returns The fields in the order of the message
 */
function readFields(data: Buffer): protobufField[] {
    const fields: protobufField[] = [];
    let position: number = 0;

    const readVarint = (): number | undefined => {
        let value: number = 0;
        let factor: number = 1;

        while (position < data.length) {
            const byte: number = data[position++];
            value += (byte & 0x7f) * factor;

            if ((byte & 0x80) === 0) { return value; }
            factor *= 128;
        }

        return undefined;
    };

    while (position < data.length) {
        const tag: number | undefined = readVarint();
        if (tag === undefined) { break; }

        const wireType: number = tag % 8;
        const field: number = Math.floor(tag / 8);

        if (wireType === 0) {
            const value: number | undefined = readVarint();
            if (value === undefined) { break; }

            fields.push({ field: field, number: value, bytes: undefined });
        }
        else if (wireType === 2) {
            const length: number | undefined = readVarint();
            if (length === undefined || position + length > data.length) { break; }

            fields.push({ field: field, number: undefined, bytes: data.subarray(position, position + length) });
            position += length;
        }
        else if (wireType === 1 || wireType === 5) {
            position += wireType === 1 ? 8 : 4;
        }
        else {
            // Unknown wire type, the data isn't a valid message
            break;
        }
    }

    return fields;
}

/**
 * @brief Decodes all messages of a message database
 *
 * @param data Content of the database
 *
 * @returns The messages in the order they were created, an incomplete message at the end is skipped
 */
export function decodeMessageDatabase(data: Buffer): databaseMessage[] {
    const messages: databaseMessage[] = [];

    for (const entry of readFields(data)) {
        if (entry.field !== 1 || entry.bytes === undefined) { continue; }

        const message: databaseMessage = { severity: 0, library: '', number: '', index: '', format: '', arguments: [] };

        for (const field of readFields(entry.bytes)) {
            const text: string = field.bytes?.toString('utf8') ?? '';

            switch (field.field) {
                case 1: message.format = text; break;
                case 2: message.severity = field.number ?? 0; break;
                case 3: message.index = text; break;
                case 5: message.library = text; break;
                case 6: if (field.bytes !== undefined) { message.arguments.push(decodeArgument(field.bytes)); } break;
                case 11: message.number = text; break;
            }
        }

        messages.push(message);
    }

    return messages;
}

/**
 * @brief Decodes an argument of a message
 */
function decodeArgument(data: Buffer): databaseArgument {
    const argument: databaseArgument = { value: '', type: 0, path: undefined };

    for (const field of readFields(data)) {
        if (field.field === 1) { argument.value = field.bytes?.toString('utf8') ?? ''; }
        if (field.field === 2) { argument.type = field.number ?? 0; }
        if (field.field === 3) { argument.path = field.bytes?.toString('utf8'); }
    }

    return argument;
}

/**
 * @brief Collects the names of the message IDs ("Synth" of "Synth 8-638"), which aren't stored in the message databases. The
 * names are read from the logs, every library (e.g. "oasys" for the synthesis) uses the same name for all its messages.
 */
export class MessageNames {
    private readonly numberNames: Map<string, string> = new Map<string, string>();
    private readonly libraryNames: Map<string, string> = new Map<string, string>();
    // Numbers that weren't found in the log of their database, they aren't searched again
    private readonly searchedNumbers: Set<string> = new Set<string>();

    /**
     * @brief Reads the names of all message IDs written in a log
     */
    addLog(content: string): void {
        for (const match of content.matchAll(LOG_MESSAGE_ID)) {
            this.numberNames.set(match[2], match[1]);
        }
    }

    /**
     * @brief Checks if the name of a message has to be searched in the log of its database. Status messages are shown without ID.
     */
    needsName(message: databaseMessage): boolean {
        return message.number !== '' && message.severity !== STATUS_CODE && !this.numberNames.has(message.number) && !this.searchedNumbers.has(message.number);
    }

    /**
     * @brief Learns the names of the libraries of messages whose ID was found in a log. Numbers that weren't found aren't searched
     * again, they get the name of their library.
     */
    learn(messages: databaseMessage[]): void {
        for (const message of messages) {
            const name: string | undefined = this.numberNames.get(message.number);

            if (name !== undefined) { this.libraryNames.set(message.library, name); }
            else if (message.number !== '') { this.searchedNumbers.add(message.number); }
        }
    }

    /**
     * @brief Gets the name of the ID of a message, e.g. "Synth" for library "oasys"
     */
    getName(message: databaseMessage): string {
        return this.numberNames.get(message.number) ?? this.libraryNames.get(message.library) ?? LIBRARY_NAMES[message.library] ?? (message.library.charAt(0).toUpperCase() + message.library.slice(1));
    }
}

/**
 * @brief Creates the text of a message: the arguments replace the %s of the format, files are links. Files referenced after the
 * arguments of the format are appended like in the log ("text [file:line]").
 *
 * @param format The format of the message
 * @param args The arguments of the message
 * @param directory Directory of the database, relative paths of files are resolved from it
 *
 * @returns The parts of the text, empty if the message has no text
 */
function formatParts(format: string, args: databaseArgument[], directory: string): messagePart[] {
    const parts: messagePart[] = [];
    let text: string = '';
    let index: number = 0;

    const addLink = (file: databaseArgument, line: databaseArgument | undefined): void => {
        if (text !== '') { parts.push(text); }
        text = '';

        const lineNumber: number = line === undefined ? NaN : parseInt(line.value, 10);
        parts.push({ text: file.value + (line === undefined ? '' : ':' + line.value), file: path.resolve(directory, file.path ?? file.value), line: isNaN(lineNumber) ? undefined : lineNumber });
    };

    for (const token of format.split(/(%s|%%)/)) {
        if (token === '%%') { text += '%'; continue; }
        if (token !== '%s') { text += token; continue; }

        const argument: databaseArgument | undefined = args[index++];

        if (argument === undefined) { text += token; }
        else if (argument.type === ARGUMENT_TYPE_FILE) { addLink(argument, undefined); }
        else { text += argument.value; }
    }

    while (index < args.length) {
        const argument: databaseArgument = args[index++];
        if (argument.type !== ARGUMENT_TYPE_FILE) { continue; }

        const line: databaseArgument | undefined = args[index]?.type === ARGUMENT_TYPE_LINE ? args[index++] : undefined;

        text = text.trimEnd() + ' [';
        addLink(argument, line);
        text = ']';
    }

    if (text !== '') { parts.push(text); }

    // Some messages start or end with a line break
    if (typeof parts[0] === 'string') { parts[0] = parts[0].trimStart(); }
    if (typeof parts[parts.length - 1] === 'string') { parts[parts.length - 1] = (parts[parts.length - 1] as string).trimEnd(); }

    return parts.filter(part => part !== '');
}

/**
 * @brief Converts a message of a database to the message shown to the user
 *
 * @param message The message of the database
 * @param names The names of the message IDs
 * @param directory Directory of the database, relative paths of files are resolved from it
 *
 * @returns The message or undefined if the message isn't shown (plain output of vivado, e.g. tables or run times)
 */
export function formatMessage(message: databaseMessage, names: MessageNames, directory: string): vivadoMessage | undefined {
    const severity: messageSeverity | undefined = DATABASE_SEVERITIES[message.severity];
    if (severity === undefined) { return undefined; }

    // Status messages without ID are plain output (e.g. separators or run times), the status messages with ID show the progress
    const hasId: boolean = message.number !== '' || message.index !== '';
    if (severity === 'status' && !hasId) { return undefined; }

    const parts: messagePart[] = formatParts(message.format, message.arguments, directory);
    if (parts.length === 0) { return undefined; }

    // Like in the log status messages are shown without ID, messages of tcl scripts have an ID without number (e.g. "runtcl-6")
    let id: string | undefined = undefined;

    if (severity !== 'status' && message.number !== '') { id = names.getName(message) + ' ' + message.number; }
    else if (severity !== 'status' && message.index !== '') { id = message.library + '-' + message.index; }

    return { severity: severity, id: id, parts: parts };
}

/**
 * @brief Reads the messages of a log, used for the simulation log because xsim doesn't write a message database. Messages
 * of vivado ("ERROR: [VRFC 10-2989] ...") and of report and assert statements ("Error: ...") are read.
 *
 * @param content The content of the log
 * @param directory Directory of the log, relative paths of files are resolved from it
 *
 * @returns The messages of the log
 */
export function parseLogMessages(content: string, directory: string): vivadoMessage[] {
    const messages: vivadoMessage[] = [];
    const lines: string[] = content.split(/\r?\n/);

    for (let index = 0; index < lines.length; index++) {
        const messageMatch: RegExpMatchArray | null = lines[index].match(LOG_MESSAGE_FORMAT);

        if (messageMatch !== null) {
            const referenceMatch: RegExpMatchArray | null = messageMatch[3].match(LOG_FILE_REFERENCE);
            const parts: messagePart[] = referenceMatch === null ? [messageMatch[3]] : [
                referenceMatch[1] + ' [',
                { text: referenceMatch[2] + ':' + referenceMatch[3], file: path.resolve(directory, referenceMatch[2]), line: parseInt(referenceMatch[3], 10) },
                ']'
            ];

            messages.push({ severity: LOG_SEVERITIES[messageMatch[1]], id: messageMatch[2], parts: parts });
            continue;
        }

        const reportMatch: RegExpMatchArray | null = lines[index].match(REPORT_FORMAT);
        if (reportMatch === null) { continue; }

        const parts: messagePart[] = [reportMatch[2]];
        const locationMatch: RegExpMatchArray | null = lines[index + 1]?.match(REPORT_LOCATION_FORMAT) ?? null;

        if (locationMatch !== null) {
            index++;
            parts[0] += ' (Time: ' + locationMatch[1] + ', Process: ' + locationMatch[2] + ')';

            if (locationMatch[3] !== undefined) {
                parts.push(' [', { text: locationMatch[3], file: path.resolve(directory, locationMatch[3]), line: undefined }, ']');
            }
        }

        messages.push({ severity: REPORT_SEVERITIES[reportMatch[1]], id: undefined, parts: parts });
    }

    return messages;
}

/**
 * @brief Gets the folder storing the messages of the vivado sessions started by the extension (<project>.cache/vhdl_vxs).
 * The cache folder is generated by vivado, so the messages are deleted when the project output files are cleaned.
 *
 * @param projectFile Absolute path to the project file
 */
export function getSessionDirectory(projectFile: string): string {
    const projectName: string = path.basename(projectFile, path.extname(projectFile));
    return path.join(path.dirname(projectFile), projectName + '.cache', 'vhdl_vxs');
}

/**
 * @brief Gets the message database and the log of a vivado session started by the extension
 *
 * @param projectFile Absolute path to the project file
 * @param session The session
 */
export function getSessionFiles(projectFile: string, session: vivadoSession): sessionFiles {
    const directory: string = getSessionDirectory(projectFile);
    return { messageDb: path.join(directory, session + '.pb'), log: path.join(directory, session + '.log') };
}

/**
 * @brief Deletes the files of a session, including the backups vivado creates of an existing log (<session>_<pid>.backup.log)
 *
 * @param projectFile Absolute path to the project file
 * @param session The session
 *
 * @returns True if all files were deleted, false if a file is still used (e.g. by a running session)
 */
export function deleteSessionFiles(projectFile: string, session: vivadoSession): boolean {
    const directory: string = getSessionDirectory(projectFile);
    if (!fs.existsSync(directory)) { return true; }

    const sessionFile: RegExp = new RegExp('^' + session + '(_\\d+\\.backup)?\\.(pb|log)$');
    let deleted: boolean = true;

    for (const file of fs.readdirSync(directory)) {
        if (!sessionFile.test(file)) { continue; }

        try {
            fs.rmSync(path.join(directory, file), { force: true });
        }
        catch {
            deleted = false;
        }
    }

    return deleted;
}

/**
 * @brief Prepares the files of a session started by the extension: the folder is created and the files of the last session
 * are deleted, so vivado doesn't create backups of them
 *
 * @param projectFile Absolute path to the project file
 * @param session The session
 *
 * @returns The files passed to vivado
 */
export function prepareSessionFiles(projectFile: string, session: vivadoSession): sessionFiles {
    fs.mkdirSync(getSessionDirectory(projectFile), { recursive: true });
    deleteSessionFiles(projectFile, session);

    return getSessionFiles(projectFile, session);
}

/**
 * @brief Gets all files containing messages of a project and the groups of their messages, like in the messages window of vivado:
 * the messages of the vivado commands (sessions started by the extension), the active synthesis and implementation runs (one group
 * for every step) and the simulation of the active simulation set
 *
 * @param project The vivado project
 * @param includeSimulation True if the messages of the simulation are included
 *
 * @returns The existing message files, sorted like the groups in the tree
 */
export function getMessageSources(project: xpr.vivadoProject, includeSimulation: boolean): messageSource[] {
    const sources: messageSource[] = [];
    const log = (file: string, search: string | undefined = undefined, occurrence: number = 1): messageLog => ({ file: file, search: search, occurrence: occurrence });
    const runSource = (labels: string[], run: xpr.vivadoRun): messageSource => ({ path: labels, file: path.join(run.directory, 'vivado.pb'), log: log(path.join(run.directory, 'runme.log')) });

    for (const [category, session] of [['Vivado Commands', 'compile'], ['Elaborated Design', 'analysis']] as [string, vivadoSession][]) {
        const files: sessionFiles = getSessionFiles(project.projectFile, session);
        sources.push({ path: [category, 'General Messages'], file: files.messageDb, log: log(files.log) });
    }

    const synthesisRun: xpr.vivadoRun | undefined = xpr.getSynthesisRun(project);
    if (synthesisRun !== undefined) { sources.push(runSource(['Synthesis', synthesisRun.id], synthesisRun)); }

    // Out-of-context runs synthesize IPs, their source set is the IP instead of the design sources
    const designSet: string | undefined = xpr.getDesignFileSet(project)?.name;

    for (const run of project.runs) {
        if (run.type.endsWith(':Synth') && run.srcSet !== undefined && run.srcSet !== designSet) {
            sources.push(runSource(['Synthesis', 'Out-of-Context Module Runs', run.id], run));
        }
    }

    const implementationRun: xpr.vivadoRun | undefined = xpr.getImplementationRun(project);

    if (implementationRun !== undefined) {
        const commandCount: Map<string, number> = new Map<string, number>();

        for (const [step, label, command] of IMPLEMENTATION_STEPS) {
            const file: string = path.join(implementationRun.directory, step + '.pb');
            if (!fs.existsSync(file)) { continue; }

            commandCount.set(command, (commandCount.get(command) ?? 0) + 1);
            sources.push({ path: ['Implementation', label], file: file, log: log(path.join(implementationRun.directory, 'runme.log'), 'Command: ' + command, commandCount.get(command)) });
        }
    }

    const simulationSet: xpr.vivadoFileSet | undefined = includeSimulation ? xpr.getSimulationFileSet(project) : undefined;

    if (simulationSet !== undefined) {
        const directory: string = getSimulationDirectory(project, simulationSet.name);

        for (const [label, file, logFile] of SIMULATION_STEPS) {
            sources.push({ path: ['Simulation', label], file: path.join(directory, file), log: log(path.join(directory, logFile)) });
        }
    }

    return sources.filter(source => fs.existsSync(source.file));
}

/**
 * @brief Gets the group of a path in the tree, missing groups are created
 */
function getGroup(categories: messageGroup[], labels: string[]): messageGroup {
    let siblings: messageGroup[] = categories;
    let group: messageGroup | undefined = undefined;

    for (let depth = 0; depth < labels.length; depth++) {
        group = siblings.find(candidate => candidate.label === labels[depth]);

        if (group === undefined) {
            group = { key: labels.slice(0, depth + 1).join('/'), label: labels[depth], files: [], time: 0, log: undefined, groups: [], messages: [] };
            siblings.push(group);
        }

        siblings = group.groups;
    }

    return group!;
}

type cachedFile<T> = {
    time: number;
    size: number;
    messages: T[];
}

/**
 * @brief Reads the messages of the message sources and builds the message tree. Files are only read again if they changed, so
 * the tree can be updated while vivado writes the messages.
 */
export class MessageReader {
    private readonly databases: Map<string, cachedFile<databaseMessage>> = new Map<string, cachedFile<databaseMessage>>();
    private readonly logs: Map<string, cachedFile<vivadoMessage>> = new Map<string, cachedFile<vivadoMessage>>();
    // Logs read for the names of the message IDs and their time of change
    private readonly scannedLogs: Map<string, number> = new Map<string, number>();
    private readonly names: MessageNames = new MessageNames();

    /**
     * @brief Reads the messages of all sources
     *
     * @param sources The message sources (see getMessageSources)
     * @param displayPath Converts the path of a referenced file to the text of its link
     *
     * @returns The categories of the message tree
     */
    read(sources: messageSource[], displayPath: (file: string) => string = (file: string): string => file): messageGroup[] {
        const categories: messageGroup[] = [];

        for (const source of sources) {
            let stats: fs.Stats;
            let messages: vivadoMessage[];

            try {
                stats = fs.statSync(source.file);
                messages = path.extname(source.file).toLowerCase() === '.log' ? this.readLog(source.file, stats) : this.readDatabase(source, stats);
            }
            catch {
                // The file was deleted meanwhile (e.g. by a new run)
                continue;
            }

            const group: messageGroup = getGroup(categories, source.path);
            group.files.push(source.file);
            group.time = Math.max(group.time, stats.mtimeMs);
            group.log ??= source.log;

            for (const message of messages) {
                group.messages.push({ ...message, parts: message.parts.map(part => typeof part === 'string' ? part : { ...part, text: displayPath(part.file) + (part.line === undefined ? '' : ':' + part.line) }) });
            }
        }

        return categories;
    }

    /**
     * @brief Reads the messages of a log
     */
    private readLog(file: string, stats: fs.Stats): vivadoMessage[] {
        let cached: cachedFile<vivadoMessage> | undefined = this.logs.get(file);

        if (cached === undefined || cached.time !== stats.mtimeMs || cached.size !== stats.size) {
            cached = { time: stats.mtimeMs, size: stats.size, messages: parseLogMessages(fs.readFileSync(file, 'utf8'), path.dirname(file)) };
            this.logs.set(file, cached);
        }

        return cached.messages;
    }

    /**
     * @brief Reads the messages of a message database, the names of new message IDs are read from the log of the database
     */
    private readDatabase(source: messageSource, stats: fs.Stats): vivadoMessage[] {
        let cached: cachedFile<databaseMessage> | undefined = this.databases.get(source.file);

        if (cached === undefined || cached.time !== stats.mtimeMs || cached.size !== stats.size) {
            cached = { time: stats.mtimeMs, size: stats.size, messages: decodeMessageDatabase(fs.readFileSync(source.file)) };
            this.databases.set(source.file, cached);
        }

        if (source.log !== undefined && cached.messages.some(message => this.names.needsName(message))) {
            this.scanLog(source.log.file);
            this.names.learn(cached.messages);
        }

        const messages: vivadoMessage[] = [];

        for (const message of cached.messages) {
            const formattedMessage: vivadoMessage | undefined = formatMessage(message, this.names, path.dirname(source.file));
            if (formattedMessage !== undefined) { messages.push(formattedMessage); }
        }

        return messages;
    }

    /**
     * @brief Reads the names of the message IDs of a log, if the log changed since it was read the last time
     */
    private scanLog(file: string): void {
        try {
            const time: number = fs.statSync(file).mtimeMs;
            if (this.scannedLogs.get(file) === time) { return; }

            this.names.addLog(fs.readFileSync(file, 'utf8'));
            this.scannedLogs.set(file, time);
        }
        catch {
            // Without log the names of the libraries are used
        }
    }
}
