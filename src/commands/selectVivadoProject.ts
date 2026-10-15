import * as vscode from 'vscode';

// Import custom libs
import * as vivado from './../lib/VivadoUtils';
import * as pathUtils from './../lib/PathUtils';
import { logError } from './../lib/LogUtils';

import { currentVivadoProjectDisplay, refreshProjectData } from '../extension';

/**
 * @brief Command sets the currently selected project for the current workspace.
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.selectVivadoProject', async () => {
        const allProjectFiles: string[] = await vivado.getAllProjectFiles();

        // Check if there are any vivado project file are in current workspace
        if (allProjectFiles.length === 0) {
            logError('There are no vivado projects (.xpr) in your workfolder!');
            return;
        }

        // Ask user to select a project
        const selectedProject: string | undefined = await vscode.window.showQuickPick(allProjectFiles, { title: 'Select a project' });
        if (selectedProject === undefined) { return; }

        // Update UI elements and update workspace storage
        await context.workspaceState.update('vhdl-vxs.currentActiveVivadoProject', selectedProject);
        currentVivadoProjectDisplay.text = 'Vivado: ' + vivado.getProjectName(selectedProject);

        refreshProjectData(context);

        // Check the version of the vivado installation, like it is done on activation
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath !== null) { vivado.checkVivadoVersion(vivadoPath); }
    });
}
