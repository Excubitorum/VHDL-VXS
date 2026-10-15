import * as fs from 'fs';
import * as path from 'path';
import * as toml from '@iarna/toml';
import * as pathUtils from './PathUtils';
import { outputChannel } from '../extension';
import { logError } from './LogUtils';

interface TomlConfig {
    libraries: {
        [key: string]: {
            files: string[];
        };
    };
}

/**
 * @brief Checks if the toml file exists
 *
 * @param workspacePath Base path of the workspace
 * @param pathToToml Path to the toml file relative to the workspace
 *
 * @returns True if the toml file exists
 */
export function tomlExists(workspacePath: string, pathToToml: string): boolean {
    return fs.existsSync(path.join(workspacePath, pathToToml));
}

/**
 * @brief Reads the toml file and gets all .vhd files
 *
 * @param workspacePath Base path for where to search paths given in toml file
 * @param pathToToml Path to the toml file relative to the workspace
 *
 * @returns An array of all files listed in toml file
 */
export function getAllEntities(workspacePath: string, pathToToml: string): string[] | null {
    pathToToml = path.join(workspacePath, pathToToml);

    console.log('Using toml file at "' + pathToToml + '"');
    outputChannel.appendLine('Using toml file at "' + pathToToml + '"');

    if (!fs.existsSync(pathToToml)) {
        logError('No file at "' + pathToToml + '"!');
        return null;
    }

    const tomlString: string = fs.readFileSync(pathToToml, 'utf8');

    if (!tomlString) {
        logError('Unable to read toml file at "' + pathToToml + '"!');
        return null;
    }

    let parsedToml: TomlConfig;

    try {
        parsedToml = toml.parse(tomlString) as unknown as TomlConfig;
    }
    catch (err) {
        logError('Unable to parse toml file at "' + pathToToml + '"! ' + String(err));
        return null;
    }

    let filesFromToml: string[] = [];

    for (const lib in parsedToml['libraries']) {
        filesFromToml = filesFromToml.concat(parsedToml['libraries'][lib]['files'] ?? []);
    }

    const filteredFiles: string[] = [];

    console.log('Found ' + filesFromToml.length + ' number of raw paths');
    outputChannel.appendLine('Found ' + filesFromToml.length + ' number of raw paths');

    // Go trough all files in toml file
    for (let fileIndex = 0; fileIndex < filesFromToml.length; fileIndex++) {
        // Resolve wildcard paths
        const resolvedPath = pathUtils.resolvePathWithWildcards(path.normalize(filesFromToml[fileIndex]), workspacePath);

        // Add all resolved paths to the file array
        for (let pathIndex = 0; pathIndex < resolvedPath.length; pathIndex++) {
            filteredFiles.push(resolvedPath[pathIndex]);
            console.log('Expanded path "' + filesFromToml[fileIndex] + '" to file "' + resolvedPath[pathIndex] + '"');
            outputChannel.appendLine('Expanded path "' + filesFromToml[fileIndex] + '" to file "' + resolvedPath[pathIndex] + '"');
        }
    }

    const noDuplicatesFiles: string[] = [...(new Set(filteredFiles))];

    return noDuplicatesFiles;
}
