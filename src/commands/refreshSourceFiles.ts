import * as vscode from 'vscode';

// Import custom libs
import * as pathUtils from './../lib/PathUtils';

import { refreshProjectData } from '../extension';

/**
 * @brief Command used to refresh the data displayed in vivado source file list.
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.refreshSourceFiles', async () => {
        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        refreshProjectData(context);
        vscode.window.showInformationMessage('Refreshed source file list!');
    });
}
