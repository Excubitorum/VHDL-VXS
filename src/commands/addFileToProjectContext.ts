import * as vscode from 'vscode';
import * as path from 'path';

// Import custom libs
import * as vivado from './../lib/VivadoUtils';
import * as pathUtils from './../lib/PathUtils';

import { refreshProjectData } from '../extension';

/**
 * @brief Command used in context menu to add a file (or all selected files) to the current project.
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.addFileToProjectContext', async (uri: vscode.Uri, selectedUris?: vscode.Uri[]) => {
        const uris: vscode.Uri[] = selectedUris !== undefined && selectedUris.length > 0 ? selectedUris : [uri];
        const filePaths: string[] = uris.map(selectedUri => path.normalize(selectedUri.fsPath)).filter(filePath => vivado.SUPPORTED_SOURCE_EXTENSIONS.includes(path.extname(filePath).toLowerCase()));

        if (filePaths.length === 0) { return; }

        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        // Get vivado install bin path
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath === null) { return; }

        if (!await vivado.addFilesToProject(context, activeProject, vivadoPath, filePaths)) { return; }

        refreshProjectData(context);
        vscode.window.showInformationMessage(filePaths.length === 1 ? 'Added file to active project!' : 'Added files to active project!');
    });
}
