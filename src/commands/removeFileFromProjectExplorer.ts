import * as vscode from 'vscode';
import * as path from 'path';

// Import custom libs
import * as vivado from './../lib/VivadoUtils';
import * as xpr from './../lib/XprUtils';
import * as pathUtils from './../lib/PathUtils';
import { logError } from './../lib/LogUtils';

import { refreshProjectData } from '../extension';

interface ProjectFileQuickPickItem extends vscode.QuickPickItem {
    projectFile: xpr.vivadoProjectFile;
}

/**
 * @brief Command used to remove a file from the current project in the Project Explorer view by selecting a file from a menu
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.removeFileFromProjectExplorer', async () => {
        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        // Get vivado install bin path
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath === null) { return; }

        const project: xpr.vivadoProject | null = vivado.readVivadoProject(activeProject);
        if (project === null) { return; }

        const items: ProjectFileQuickPickItem[] = [];

        for (const fileSet of project.fileSets) {
            for (const file of fileSet.files) {
                items.push({
                    label: path.relative(pathUtils.getWorkspacePath() ?? '', file.path).replaceAll('\\', '/'),
                    description: fileSet.name,
                    projectFile: file
                });
            }
        }

        if (items.length === 0) {
            logError('The active project has no source files!');
            return;
        }

        // Ask user to pick a file
        const fileToRemove: ProjectFileQuickPickItem | undefined = await vscode.window.showQuickPick(items, { title: 'Select a file to remove from project' });
        if (fileToRemove === undefined) { return; }

        if (!await vivado.removeFilesFromProject(context, activeProject, vivadoPath, [fileToRemove.projectFile])) { return; }

        refreshProjectData(context);
        vscode.window.showInformationMessage('Removed file from active project!');
    });
}
