import * as fs from 'fs';
import * as path from 'path';
import { XMLParser } from 'fast-xml-parser';
import { extractDesignUnitNames } from './HdlUtils';

/*
 * This file contains all functions used to read data directly from a vivado project file (.xpr).
 * Reading the project file directly is much faster than starting vivado, which takes multiple seconds.
 * All modifications to a project are done by vivado itself (see res/project.tcl).
 *
 * This file must not import vscode, so it can be tested without a running instance of vs code.
 */

export interface vivadoProjectFile {
    /** Absolute path of the file used by the project */
    path: string;
    /** Name of the file set the file belongs to */
    fileSet: string;
    /** Vivado file type, e.g. 'VHDL', 'VHDL 2008' or 'XDC' */
    fileType: string;
    /** Absolute path of the original file, if the file was imported (copied) into the project */
    importedFrom: string | undefined;
    /** False, if the file was disabled by the user */
    enabled: boolean;
    /** True, if the file isn't used in the hierarchy of the top level (automatically disabled by vivado) */
    unused: boolean;
}

export interface vivadoFileSet {
    name: string;
    /** File set type, e.g. 'DesignSrcs', 'Constrs', 'SimulationSrcs' */
    type: string;
    /** Top level of the file set, undefined if not set */
    top: string | undefined;
    files: vivadoProjectFile[];
}

export interface simulationSourcePlan {
    /** Occurrences of the file in the design sources, the file is moved from there to the simulation sources */
    designFiles: vivadoProjectFile[];
    /** Copies of the file imported into the simulation set, they are replaced by the file itself */
    importedCopies: vivadoProjectFile[];
    /** True if the file itself isn't part of the simulation set yet */
    add: boolean;
}

export interface vivadoRun {
    id: string;
    /** Run type, e.g. 'Ft3:Synth' or 'Ft2:EntireDesign' */
    type: string;
    part: string;
    /** Absolute path of the run directory */
    directory: string;
    /** True if this run is the active run */
    isCurrent: boolean;
    /** Name of the parent synthesis run, only set for implementation runs */
    synthRun: string | undefined;
    /** Name of the file set synthesized by the run, only set for synthesis runs (an IP for out-of-context runs) */
    srcSet: string | undefined;
}

export interface vivadoProject {
    name: string;
    /** Absolute path to the project file (.xpr) */
    projectFile: string;
    /** Absolute path to the directory of the project file */
    projectDir: string;
    part: string;
    boardPart: string;
    targetLanguage: string;
    targetSimulator: string;
    defaultLib: string;
    activeSimSet: string;
    fileSets: vivadoFileSet[];
    runs: vivadoRun[];
}

// Known file set types and their display names
export const FILE_SET_DISPLAY_NAMES: { [type: string]: string } = {
    'DesignSrcs': 'Design Sources',
    'Constrs': 'Constraints',
    'SimulationSrcs': 'Simulation Sources',
    'BlockSrcs': 'IP Sources',
    'Utils': 'Utility Sources'
};

// File types stored in the "SFType" attribute of a file
const SF_TYPES: { [sfType: string]: string } = {
    'VHDL': 'VHDL',
    'VHDL2008': 'VHDL 2008',
    'VHDL2019': 'VHDL 2019',
    'Verilog': 'Verilog',
    'SVerilog': 'SystemVerilog',
    'SystemVerilog': 'SystemVerilog',
    'VerilogHeader': 'Verilog Header',
    'SVerilogHeader': 'Verilog Header'
};

// File types derived from the file extension if no explicit file type is set
const FILE_TYPES_BY_EXTENSION: { [extension: string]: string } = {
    '.vhd': 'VHDL',
    '.vhdl': 'VHDL',
    '.vho': 'VHDL',
    '.v': 'Verilog',
    '.vo': 'Verilog',
    '.sv': 'SystemVerilog',
    '.vh': 'Verilog Header',
    '.svh': 'Verilog Header',
    '.xdc': 'XDC',
    '.tcl': 'TCL',
    '.xci': 'IP',
    '.xcix': 'IP',
    '.bd': 'Block Designs',
    '.coe': 'Coefficient Files',
    '.mem': 'Memory File',
    '.wcfg': 'Waveform Configuration File',
    '.dcp': 'Design Checkpoint',
    '.edf': 'EDIF',
    '.edif': 'EDIF'
};

export const VHDL_FILE_TYPES: string[] = ['VHDL', 'VHDL 2008', 'VHDL 2019'];
export const VERILOG_FILE_TYPES: string[] = ['Verilog', 'SystemVerilog'];

type xmlNode = { [key: string]: unknown };

/**
 * @brief Returns the attribute value of a parsed xml node
 */
function getAttribute(node: xmlNode | undefined, name: string): string | undefined {
    if (node === undefined || typeof node !== 'object') { return undefined; }

    const value = node['@_' + name];
    return value === undefined ? undefined : String(value);
}

/**
 * @brief Returns the child nodes with a given name as an array
 */
function getChildren(node: xmlNode | undefined, name: string): xmlNode[] {
    if (node === undefined || typeof node !== 'object') { return []; }

    const children = node[name];

    if (children === undefined || children === null || children === '') { return []; }
    if (Array.isArray(children)) { return children as xmlNode[]; }

    return [children as xmlNode];
}

/**
 * @brief Converts a list of <Option Name="" Val=""/> nodes to a map, the first occurrence of a name is used
 */
function getOptions(node: xmlNode | undefined): Map<string, string> {
    const options = new Map<string, string>();

    for (const option of getChildren(node, 'Option')) {
        const name = getAttribute(option, 'Name');
        if (name !== undefined && !options.has(name)) {
            options.set(name, getAttribute(option, 'Val') ?? '');
        }
    }

    return options;
}

/**
 * @brief Resolves a path from a project file, which can contain vivado path variables like $PPRDIR
 *
 * @param rawPath The path as written in the project file
 * @param projectDir Absolute path of the project directory
 * @param projectName Name of the project
 *
 * @returns The absolute and normalized path
 */
export function resolveProjectPath(rawPath: string, projectDir: string, projectName: string): string {
    const variables: [string, string][] = [
        ['$PPRDIR', projectDir],
        ['$PSRCDIR', path.join(projectDir, projectName + '.srcs')],
        ['$PGENDIR', path.join(projectDir, projectName + '.gen')],
        ['$PRUNDIR', path.join(projectDir, projectName + '.runs')],
        ['$PCACHEDIR', path.join(projectDir, projectName + '.cache')],
        ['$PSIMDIR', path.join(projectDir, projectName + '.sim')],
        ['$PIPUSERFILESDIR', path.join(projectDir, projectName + '.ip_user_files')],
        ['$PHWDIR', path.join(projectDir, projectName + '.hw')]
    ];

    for (const [variable, value] of variables) {
        if (rawPath.startsWith(variable + '/') || rawPath === variable) {
            return path.normalize(path.join(value, rawPath.substring(variable.length)));
        }
    }

    if (path.isAbsolute(rawPath)) {
        return path.normalize(rawPath);
    }

    return path.normalize(path.join(projectDir, rawPath));
}

/**
 * @brief Gets the vivado file type of a file node in the project file
 */
function getFileType(filePath: string, fileInfo: xmlNode | undefined): string {
    const sfType = getAttribute(fileInfo, 'SFType');

    if (sfType !== undefined) {
        return SF_TYPES[sfType] ?? sfType;
    }

    return FILE_TYPES_BY_EXTENSION[path.extname(filePath).toLowerCase()] ?? 'Unknown';
}

/**
 * @brief Parses the content of a vivado project file
 *
 * @param projectFile Absolute path to the project file, used to resolve paths
 * @param content The content of the project file
 *
 * @returns The parsed project
 */
export function parseProject(projectFile: string, content: string): vivadoProject {
    const parser = new XMLParser({
        ignoreAttributes: false,
        attributeNamePrefix: '@_',
        parseAttributeValue: false,
        parseTagValue: false
    });

    const document = parser.parse(content) as xmlNode;
    const projectNode = document['Project'] as xmlNode | undefined;

    if (projectNode === undefined || typeof projectNode !== 'object') {
        throw new Error('File "' + projectFile + '" is not a vivado project file!');
    }

    const projectDir = path.dirname(projectFile);
    const projectName = path.basename(projectFile, path.extname(projectFile));
    const configuration = getOptions(getChildren(projectNode, 'Configuration')[0]);

    const fileSets: vivadoFileSet[] = [];

    for (const fileSetNode of getChildren(getChildren(projectNode, 'FileSets')[0], 'FileSet')) {
        const fileSetName = getAttribute(fileSetNode, 'Name') ?? '';
        const fileSetOptions = getOptions(getChildren(fileSetNode, 'Config')[0]);
        const files: vivadoProjectFile[] = [];

        for (const fileNode of getChildren(fileSetNode, 'File')) {
            const rawPath = getAttribute(fileNode, 'Path');
            if (rawPath === undefined) { continue; }

            const fileInfo = getChildren(fileNode, 'FileInfo')[0];
            const fileAttributes = getOptionsFromAttrs(fileInfo);
            const filePath = resolveProjectPath(rawPath, projectDir, projectName);
            const importPath = fileAttributes.get('ImportPath');

            files.push({
                path: filePath,
                fileSet: fileSetName,
                fileType: getFileType(filePath, fileInfo),
                importedFrom: importPath === undefined ? undefined : resolveProjectPath(importPath, projectDir, projectName),
                enabled: fileAttributes.get('UserDisabled') !== '1',
                unused: fileAttributes.get('AutoDisabled') === '1'
            });
        }

        const top = fileSetOptions.get('TopModule');

        fileSets.push({
            name: fileSetName,
            type: getAttribute(fileSetNode, 'Type') ?? '',
            top: top === undefined || top === '' ? undefined : top,
            files: files
        });
    }

    const runs: vivadoRun[] = [];

    for (const runNode of getChildren(getChildren(projectNode, 'Runs')[0], 'Run')) {
        const runId = getAttribute(runNode, 'Id') ?? '';
        const runDir = getAttribute(runNode, 'Dir') ?? ('$PRUNDIR/' + runId);

        runs.push({
            id: runId,
            type: getAttribute(runNode, 'Type') ?? '',
            part: getAttribute(runNode, 'Part') ?? '',
            directory: resolveProjectPath(runDir, projectDir, projectName),
            isCurrent: getAttribute(runNode, 'State') === 'current',
            synthRun: getAttribute(runNode, 'SynthRun'),
            srcSet: getAttribute(runNode, 'SrcSet')
        });
    }

    return {
        name: projectName,
        projectFile: projectFile,
        projectDir: projectDir,
        part: configuration.get('Part') ?? '',
        boardPart: configuration.get('BoardPart') ?? '',
        targetLanguage: configuration.get('TargetLanguage') ?? 'Verilog',
        targetSimulator: configuration.get('TargetSimulator') ?? 'XSim',
        defaultLib: configuration.get('DefaultLib') ?? 'xil_defaultlib',
        activeSimSet: configuration.get('ActiveSimSet') ?? 'sim_1',
        fileSets: fileSets,
        runs: runs
    };
}

/**
 * @brief Converts a list of <Attr Name="" Val=""/> nodes to a map, the first occurrence of a name is used
 */
function getOptionsFromAttrs(node: xmlNode | undefined): Map<string, string> {
    const attributes = new Map<string, string>();

    for (const attribute of getChildren(node, 'Attr')) {
        const name = getAttribute(attribute, 'Name');
        if (name !== undefined && !attributes.has(name)) {
            attributes.set(name, getAttribute(attribute, 'Val') ?? '');
        }
    }

    return attributes;
}

/**
 * @brief Reads and parses a vivado project file
 *
 * @param projectFile Absolute path to the project file
 *
 * @returns The parsed project
 */
export function readProject(projectFile: string): vivadoProject {
    return parseProject(projectFile, fs.readFileSync(projectFile, 'utf8'));
}

/**
 * @brief Gets the first file set of a type
 */
export function getFileSetOfType(project: vivadoProject, type: string): vivadoFileSet | undefined {
    return project.fileSets.find(fileSet => fileSet.type === type);
}

/**
 * @brief Gets the design source file set (normally sources_1)
 */
export function getDesignFileSet(project: vivadoProject): vivadoFileSet | undefined {
    return getFileSetOfType(project, 'DesignSrcs');
}

/**
 * @brief Gets the active simulation file set (normally sim_1)
 */
export function getSimulationFileSet(project: vivadoProject): vivadoFileSet | undefined {
    return project.fileSets.find(fileSet => fileSet.type === 'SimulationSrcs' && fileSet.name === project.activeSimSet) ?? getFileSetOfType(project, 'SimulationSrcs');
}

/**
 * @brief Gets the constraint file set used by the active synthesis run (normally constrs_1)
 */
export function getConstraintFileSet(project: vivadoProject): vivadoFileSet | undefined {
    return getFileSetOfType(project, 'Constrs');
}

/**
 * @brief Gets the active synthesis run
 */
export function getSynthesisRun(project: vivadoProject): vivadoRun | undefined {
    const synthRuns = project.runs.filter(run => run.type.endsWith(':Synth'));
    return synthRuns.find(run => run.isCurrent) ?? synthRuns[0];
}

/**
 * @brief Gets the active implementation run
 */
export function getImplementationRun(project: vivadoProject): vivadoRun | undefined {
    const implRuns = project.runs.filter(run => run.synthRun !== undefined || run.type.endsWith(':EntireDesign'));
    return implRuns.find(run => run.isCurrent) ?? implRuns[0];
}

/**
 * @brief Gets the top level of the design sources
 */
export function getTopLevel(project: vivadoProject): string | undefined {
    return getDesignFileSet(project)?.top;
}

/**
 * @brief Compares two paths, case insensitive on windows
 */
export function isSamePath(pathA: string, pathB: string): boolean {
    const normalizedA = path.normalize(pathA);
    const normalizedB = path.normalize(pathB);

    if (process.platform === 'win32') {
        return normalizedA.toLowerCase() === normalizedB.toLowerCase();
    }

    return normalizedA === normalizedB;
}

/**
 * @brief Finds all occurrences of a file in the project, also files imported into the project are found by their origin
 *
 * @param project The project to search in
 * @param filePath Absolute path of the file
 *
 * @returns All project files matching the path
 */
export function findProjectFiles(project: vivadoProject, filePath: string): vivadoProjectFile[] {
    const matches: vivadoProjectFile[] = [];

    for (const fileSet of project.fileSets) {
        for (const file of fileSet.files) {
            if (isSamePath(file.path, filePath) || (file.importedFrom !== undefined && isSamePath(file.importedFrom, filePath))) {
                matches.push(file);
            }
        }
    }

    return matches;
}

/**
 * @brief Gets the file of the design sources that declares the top level
 *
 * @param project The project
 *
 * @returns The file or undefined if no top level is set or no enabled file declares it
 */
export function getTopLevelFile(project: vivadoProject): vivadoProjectFile | undefined {
    const designFileSet: vivadoFileSet | undefined = getDesignFileSet(project);
    const topLevel: string | undefined = designFileSet?.top;

    if (designFileSet === undefined || topLevel === undefined) { return undefined; }

    return designFileSet.files.find(file => file.enabled && extractDesignUnitNames(file.path).some(name => name.toLowerCase() === topLevel.toLowerCase()));
}

/**
 * @brief Plans what has to be done to make a file part of the simulation sources. Files of the design sources are also used by the
 * simulation, only testbenches and files used only for the simulation have to be added to the simulation sources. A testbench
 * that was added to the design sources is moved, a copy imported into the simulation set (e.g. by "Copy sources into project" of
 * the vivado GUI) is replaced by the file itself, so changes of the file are used by the simulation.
 *
 * @param project The project
 * @param filePath Absolute path of the file
 *
 * @returns The plan, nothing has to be done if the file is part of the simulation sources already
 */
export function planSimulationSource(project: vivadoProject, filePath: string): simulationSourcePlan {
    const simulationSetName: string | undefined = getSimulationFileSet(project)?.name;
    const designSetNames: string[] = project.fileSets.filter(fileSet => fileSet.type === 'DesignSrcs').map(fileSet => fileSet.name);
    const occurrences: vivadoProjectFile[] = findProjectFiles(project, filePath);

    return {
        designFiles: occurrences.filter(file => designSetNames.includes(file.fileSet)),
        importedCopies: occurrences.filter(file => file.fileSet === simulationSetName && file.importedFrom !== undefined),
        add: !occurrences.some(file => file.fileSet === simulationSetName && file.importedFrom === undefined)
    };
}

/**
 * @brief Gets the common file type of all files of a language, used to display the vhdl/verilog version of a project
 *
 * @param project The project to check
 * @param fileTypes The file types belonging to the language
 *
 * @returns The common file type, 'Mixed (...)' if multiple are used or 'None' if no file of the language exists
 */
export function getCommonFileType(project: vivadoProject, fileTypes: string[]): string {
    const usedTypes = new Set<string>();

    for (const fileSet of project.fileSets) {
        if (fileSet.type !== 'DesignSrcs' && fileSet.type !== 'SimulationSrcs') { continue; }

        for (const file of fileSet.files) {
            if (fileTypes.includes(file.fileType)) {
                usedTypes.add(file.fileType);
            }
        }
    }

    if (usedTypes.size === 0) { return 'None'; }
    if (usedTypes.size === 1) { return [...usedTypes][0]; }

    return 'Mixed (' + [...usedTypes].sort().join(', ') + ')';
}
