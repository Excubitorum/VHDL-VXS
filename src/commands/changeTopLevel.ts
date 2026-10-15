import * as vscode from 'vscode';
import * as path from 'path';

// Import custom libs
import * as tomlUtils from './../lib/TomlUtils';
import * as vivado from './../lib/VivadoUtils';
import * as xpr from './../lib/XprUtils';
import * as entityUtils from './../lib/EntityUtils';
import * as pathUtils from './../lib/PathUtils';
import { logError } from './../lib/LogUtils';

import { currentTopLevelDisplay, refreshProjectData } from '../extension';

/**
 * @brief Command changes the current top level entity of the active project. The entities are read from the files listed
 * in the toml file, if no toml file exists the design sources of the project are used.
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.changeTopLevel', async () => {
        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        // Get vivado install bin path
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath === null) { return; }

        // Get toml file path set in vs code setting
        const pathToToml = pathUtils.getTomlLocalPath();
        if (pathToToml === null) { return; }

        const project: xpr.vivadoProject | null = vivado.readVivadoProject(activeProject);
        if (project === null) { return; }

        let sourceFiles: string[];

        // Get all entities listed in toml file or in the design sources of the project
        if (tomlUtils.tomlExists(pathUtils.getWorkspacePath()!, pathToToml)) {
            const tomlFiles: string[] | null = tomlUtils.getAllEntities(pathUtils.getWorkspacePath()!, pathToToml);
            if (tomlFiles === null) { return; }
            sourceFiles = tomlFiles;
        }
        else {
            sourceFiles = (xpr.getDesignFileSet(project)?.files ?? []).map(file => file.path);
        }

        const currentTopLevel: string | undefined = xpr.getTopLevel(project);
        const entities: vscode.QuickPickItem[] = [];

        // Collect all entities/modules, testbenches can't be a top level of the design
        for (const sourceFile of sourceFiles) {
            if (entityUtils.isTestbenchFile(sourceFile)) { continue; }

            for (const entityName of entityUtils.extractDesignUnitNames(sourceFile)) {
                if (entities.some(entity => entity.label.toLowerCase() === entityName.toLowerCase())) { continue; }

                entities.push({
                    label: entityName,
                    description: (entityName === currentTopLevel ? '(current) ' : '') + path.relative(pathUtils.getWorkspacePath()!, sourceFile).replaceAll('\\', '/')
                });
            }
        }

        if (entities.length === 0) {
            logError('No entities found! Check your toml file or the design sources of the project!');
            return;
        }

        entities.sort((a, b) => a.label.localeCompare(b.label));

        // Ask user to pick a entity
        const newTopLevel: vscode.QuickPickItem | undefined = await vscode.window.showQuickPick(entities, { title: 'Select new top level entity' });
        if (newTopLevel === undefined) { return; }

        // Update project, UI elements and remove the outputs of the old top level
        if (!await vivado.setProjectTopLevel(context, activeProject, vivadoPath, newTopLevel.label)) { return; }

        currentTopLevelDisplay.text = 'Top Level: ' + newTopLevel.label;
        refreshProjectData(context);
        vscode.commands.executeCommand('vhdl-vxs.cleanCompileFiles');
    });
}
