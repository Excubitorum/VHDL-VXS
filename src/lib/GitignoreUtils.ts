/*
 * Creates the entries of a .gitignore file for vivado projects. This file must not import vscode, so it can be tested
 * without a running instance of vs code.
 */

export type gitignoreSection = {
    /** Name shown in the selection and written as comment above the entries */
    name: string;
    /** Description shown in the selection */
    description: string;
    /** Entries of the section, a negation (!) has to follow the entries it excludes from */
    entries: string[];
}

export const GITIGNORE_SECTIONS: gitignoreSection[] = [
    {
        name: 'Vivado: generated folders',
        description: 'Runs, caches, simulations, generated IP and block design outputs',
        entries: [
            '*.cache/',
            '*.hw/',
            '*.ip_user_files/',
            '*.sim/',
            '*.runs/',
            '*.gen/',
            '*.sdk/',
            '*.srcs/sources_1/bd/*/hdl/',
            '*.srcs/sources_1/bd/*/ip/',
            '*.srcs/sources_1/bd/*/ui/',
            '*.srcs/sources_1/bd/*/sim/',
            '*.srcs/sources_1/bd/*/synth/',
            '*.srcs/sources_1/bd/*/*.hwdef',
            '*.srcs/sources_1/bd/*/*.bxml',
            '*.srcs/sources_1/ip/*/*',
            '!*.srcs/sources_1/ip/*/*.xci'
        ]
    },
    {
        name: 'Vivado: logs, journals, backups',
        description: 'Logs and journals of vivado, .Xil folder, webtalk',
        entries: [
            '*.jou',
            '*.log',
            '*.str',
            '*.backup.jou',
            '*.backup.log',
            'vivado*.jou',
            'vivado*.log',
            'vivado_pid*.str',
            '.Xil/',
            '*.debug',
            'webtalk*'
        ]
    },
    {
        name: 'XSim: simulation outputs',
        description: 'Work libraries, compiled designs, waveform databases and VCD files of simulations outside of the project',
        entries: [
            'xsim_work/',
            'xsim.dir/',
            '*.wdb',
            '*.vcd',
            '*.pb',
            '*.vdb'
        ]
    },
    {
        name: 'Vivado: bitstreams and output files',
        description: 'Bitstreams, debug probes, checkpoints, hardware exports (remove if they should be versioned)',
        entries: [
            '*.bit',
            '*.bin',
            '*.ltx',
            '*.dcp',
            '*.xsa'
        ]
    }
];

/**
 * @brief Gets the entries of a section that are missing in a .gitignore file. A negation is added again if an entry
 * before it is added, else the new entry would override the negation.
 *
 * @param section The section to check
 * @param existingEntries The entries of the .gitignore file (trimmed, without comments and empty lines)
 *
 * @returns The entries to add, in the order of the section
 */
function getMissingEntries(section: gitignoreSection, existingEntries: Set<string>): string[] {
    const missing: string[] = [];

    for (const entry of section.entries) {
        if (!existingEntries.has(entry) || (entry.startsWith('!') && missing.length > 0)) {
            missing.push(entry);
        }
    }

    return missing;
}

/**
 * @brief Adds the entries of the sections to the content of a .gitignore file. Existing entries are kept and not added
 * again, only missing entries are appended below a comment with the name of their section.
 *
 * @param content The current content of the .gitignore file (empty string if it doesn't exist)
 * @param sections The sections to add
 *
 * @returns The new content and the number of added entries (0 if the file already contains all entries)
 */
export function mergeGitignore(content: string, sections: gitignoreSection[]): { content: string, addedEntries: number } {
    const newline: string = content.includes('\r\n') ? '\r\n' : '\n';
    const existingEntries: Set<string> = new Set(content.split(/\r?\n/).map(line => line.trim()).filter(line => line !== '' && !line.startsWith('#')));

    const blocks: string[] = [];
    let addedEntries: number = 0;

    for (const section of sections) {
        const missing: string[] = getMissingEntries(section, existingEntries);
        if (missing.length === 0) { continue; }

        blocks.push(['# ' + section.name, ...missing].join(newline));
        addedEntries += missing.length;
    }

    if (blocks.length === 0) { return { content: content, addedEntries: 0 }; }

    // Separate the new entries from the existing content by an empty line
    let prefix: string = content;
    if (prefix.trim() === '') { prefix = ''; }
    else if (prefix.endsWith(newline + newline)) { /* already separated */ }
    else if (prefix.endsWith(newline)) { prefix += newline; }
    else { prefix += newline + newline; }

    return { content: prefix + blocks.join(newline + newline) + newline, addedEntries: addedEntries };
}
