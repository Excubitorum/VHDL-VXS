import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as vivado from './VivadoUtils';
import { logError } from './LogUtils';

/**
 * @brief Resolves a path with wildcard syntax to an array of all possible paths
 *
 * @param wildcardPath The raw path including the wildcard syntax
 * @param baseDir The path to from where the path should be explored
 *
 * @returns An array of all possible paths included by the provided path
 */
export function resolvePathWithWildcards(wildcardPath: string, baseDir: string = getWorkspacePath()!): string[] {
    const parts = wildcardPath.split(path.sep);
    const results: string[] = [];

    function recursiveResolve(dir: string, remainingParts: string[]): void {
        if (remainingParts.length === 0) {
            if (fs.existsSync(dir)) {
                results.push(path.normalize(dir));
            }
            return;
        }

        const currentPart = remainingParts[0];
        const restParts = remainingParts.slice(1);

        if (currentPart === '**') {
            if (remainingParts.length === 1 && remainingParts[0] === '**') {
                recursiveResolve(dir, []);
            }
            recursiveResolve(dir, restParts);
            const entries = fs.readdirSync(dir, { withFileTypes: true });
            for (const entry of entries) {
                if (entry.isDirectory()) {
                    recursiveResolve(path.join(dir, entry.name), remainingParts);
                }
            }
        } else if (currentPart === '*') {
            const entries = fs.readdirSync(dir, { withFileTypes: true });
            for (const entry of entries) {
                if (entry.isDirectory()) {
                    recursiveResolve(path.join(dir, entry.name), restParts);
                }
            }
        } else if (currentPart.includes('*')) { //Handle patterns like *.vhd
            const entries = fs.readdirSync(dir, { withFileTypes: true });
            const regex = new RegExp(`^${currentPart.replace(/\./g, '\\.').replace(/\*/g, '.*')}$`); //escape . for regex
            for (const entry of entries) {
                if (entry.name.match(regex)) {
                    recursiveResolve(path.join(dir, entry.name), restParts);
                }
            }
        } else {
            const nextDir = path.join(dir, currentPart);
            if (fs.existsSync(nextDir)) {
                recursiveResolve(nextDir, restParts);
            }
        }
    }

    recursiveResolve(baseDir, parts);
    return results;
}

/**
 * @brief Gets the currently selected vivado project from the workspace storage
 *
 * @param context Context from where the command was ran
 * @param showError If an error should be shown to the user if no project is selected
 *
 * @returns The workspace path to the current project
 */
export function getCurrentVivadoProject(context: vscode.ExtensionContext, showError: boolean = true): string | null {
    const activeProject: string | undefined = context.workspaceState.get('vhdl-vxs.currentActiveVivadoProject', undefined);

    // Check if no project is set in current workspace
    if (activeProject === undefined) {
        logError('No vivado project selected!', showError);
        return null;
    }

    // Check if the project file still exists
    if (!fs.existsSync(getAbsolutePath(activeProject))) {
        logError('The selected vivado project "' + activeProject + '" doesn\'t exist anymore! Please select a project!', showError);
        return null;
    }

    return activeProject;
}

/**
 * @brief Gets the currently selected XSim testbench from the workspace storage
 *
 * @param context Context from where the command was ran
 *
 * @returns The name of the testbench
 */
export function getCurrentXsimTestbench(context: vscode.ExtensionContext): string | null {
    const activeTestbench: string | undefined = context.workspaceState.get('vhdl-vxs.currentActiveXsimTestbench', undefined);

    // Check if no testbench is set in current workspace
    if (activeTestbench === undefined) {
        logError('No XSim testbench selected!');
        return null;
    }

    return activeTestbench;
}

/**
 * @brief Gets the currently selected XSim test script from the workspace storage
 *
 * @param context Context from where the command was ran
 *
 * @returns The workspace path to the current XSim test script or null if no script is selected
 */
export function getCurrentXsimTestScript(context: vscode.ExtensionContext): string | null {
    const activeTestScript: string | undefined = context.workspaceState.get('vhdl-vxs.currentActiveXsimTestScript', undefined);

    return activeTestScript === undefined ? null : activeTestScript;
}

/**
 * @brief Gets the path to the current workspace
 *
 * @returns The current workspace path
 */
export function getWorkspacePath(): string | null {
    const workspaceFolders = vscode.workspace.workspaceFolders;

    if (workspaceFolders === undefined || workspaceFolders.length === 0) {
        return null;
    }

    return workspaceFolders[0].uri.fsPath;
}

/**
 * @brief Converts a workspace path (as stored for the active project) to an absolute path
 *
 * @param workspacePath The path relative to the workspace
 *
 * @returns The absolute path
 */
export function getAbsolutePath(workspacePath: string): string {
    return path.join(getWorkspacePath() ?? '', workspacePath);
}

/**
 * @brief Converts an absolute path to a path relative to the workspace (format used to store the active project)
 *
 * @param absolutePath The absolute path
 *
 * @returns The path relative to the workspace with forward slashes and a leading slash
 */
export function getWorkspaceRelativePath(absolutePath: string): string {
    return '/' + path.relative(getWorkspacePath() ?? '', absolutePath).replaceAll('\\', '/');
}

/**
 * @brief Gets the vivado binary path from the vs code settings and checks for an installation
 *
 * @param showError If an error should be shown to the user if no installation is found
 *
 * @returns The path to the bin folder of a valid vivado installation
 */
export function getVivadoBinPath(showError: boolean = true): string | null {
    const vivadoPath = vscode.workspace.getConfiguration('vhdl-vxs').get<string>('vivadoBinPath');

    // Check if no vivado path has been set
    if (vivadoPath === undefined || vivadoPath.trim() === '') {
        logError('No vivado installation folder defined in settings!', showError);
        return null;
    }

    // Check if path is a valid vivado install path, also the installation folder can be set
    const binPath: string | null = vivado.resolveVivadoBinPath(path.normalize(vivadoPath.trim()));

    if (binPath === null) {
        logError('No vivado installation at provided path "' + vivadoPath + '"! Check your settings (vhdl-vxs.vivadoBinPath)!', showError);
        return null;
    }

    return binPath;
}

/**
 * @brief Gets the toml path from the settings file
 *
 * @returns The path to the project toml file as a string
 */
export function getTomlLocalPath(): string | null {
    const pathToToml = vscode.workspace.getConfiguration('vhdl-vxs').get<string>('tomlPath');

    // Check if no toml path has been set
    if (pathToToml === undefined) {
        logError('No path for toml file set! Please change in settings!');
        return null;
    }

    return pathToToml;
}

/**
 * @brief Converts a path to the format used in tcl scripts (forward slashes)
 *
 * @param pathToConvert The path to convert
 *
 * @returns The path with forward slashes
 */
export function toTclPath(pathToConvert: string): string {
    return pathToConvert.replaceAll('\\', '/');
}
