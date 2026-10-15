import * as vscode from 'vscode';
import * as path from 'path';
import * as pathUtils from './PathUtils';
import * as xpr from './XprUtils';
import * as entityUtils from './EntityUtils';
import * as vivado from './VivadoUtils';
import { isValidRunTime } from './XsimScripts';

// Generation and execution of the simulation scripts
export type { simulationCommands } from './XsimScripts';
export { getSimulationDirectory, getVcdPath, needsScriptGeneration, writeStamp, parseSimulationCommands, writeRunScripts } from './XsimScripts';

export interface TestbenchQuickPickItem extends vscode.QuickPickItem {
    testbench: string;
}

/**
 * @brief Gets all tcl scripts in the current workspace, that can be used as XSim test scripts
 *
 * @returns An array of all tcl scripts (workspace paths)
 */
export async function getAllTestScripts(): Promise<string[]> {
    const testScripts: vscode.Uri[] = await vscode.workspace.findFiles('**/*.tcl', vivado.GENERATED_FOLDERS_EXCLUDE);

    return testScripts.map(testScript => pathUtils.getWorkspaceRelativePath(testScript.fsPath)).sort();
}

/**
 * @brief Gets all entities/modules of a project that can be simulated as testbench. All design units of the simulation sources
 * and testbenches in the design sources are returned, testbenches are listed first.
 *
 * @param project The vivado project
 *
 * @returns Quick pick items of all testbench candidates
 */
export function getTestbenchCandidates(project: xpr.vivadoProject): TestbenchQuickPickItem[] {
    const testbenches: TestbenchQuickPickItem[] = [];
    const otherUnits: TestbenchQuickPickItem[] = [];
    const foundNames: Set<string> = new Set<string>();

    const addCandidates = (files: xpr.vivadoProjectFile[], onlyTestbenches: boolean): void => {
        for (const file of files) {
            const isTestbench: boolean = entityUtils.isTestbenchFile(file.path);
            if (onlyTestbenches && !isTestbench) { continue; }

            for (const name of entityUtils.extractDesignUnitNames(file.path)) {
                if (foundNames.has(name.toLowerCase())) { continue; }
                foundNames.add(name.toLowerCase());

                (isTestbench ? testbenches : otherUnits).push({
                    label: name,
                    description: path.relative(pathUtils.getWorkspacePath() ?? '', file.path).replaceAll('\\', '/'),
                    testbench: name
                });
            }
        }
    };

    addCandidates(xpr.getSimulationFileSet(project)?.files ?? [], false);
    addCandidates(xpr.getDesignFileSet(project)?.files ?? [], true);

    return [...testbenches, ...otherUnits];
}

/**
 * @brief Gets the simulation time configured in the settings
 *
 * @returns The simulation time or null if it isn't valid
 */
export function getRunTime(): string | null {
    const runTime: string = (vscode.workspace.getConfiguration('vhdl-vxs').get<string>('xsimRunTime') ?? 'all').trim();

    return isValidRunTime(runTime) ? runTime : null;
}
