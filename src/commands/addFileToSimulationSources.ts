import * as vscode from 'vscode';
import * as path from 'path';

// Import custom libs
import * as vivado from './../lib/VivadoUtils';
import * as xpr from './../lib/XprUtils';
import * as pathUtils from './../lib/PathUtils';
import { logError } from './../lib/LogUtils';

import { refreshProjectData } from '../extension';

/**
 * @brief Command used to add a file (or all selected files) to the simulation sources of the current project, independent of the
 * file set "Add File to Project" would select. It is used from the explorer, the editor context menu and the command palette
 * (file of the active editor).
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.addFileToSimulationSources', async (uri?: vscode.Uri, selectedUris?: vscode.Uri[]) => {
        const activeEditor: vscode.TextEditor | undefined = vscode.window.activeTextEditor;
        const uris: vscode.Uri[] = selectedUris !== undefined && selectedUris.length > 0
            ? selectedUris
            : (uri !== undefined ? [uri] : (activeEditor !== undefined ? [activeEditor.document.uri] : []));

        if (uris.length === 0) {
            logError('No open file!');
            return;
        }

        const filePaths: string[] = uris.map(selectedUri => path.normalize(selectedUri.fsPath)).filter(filePath => vivado.SIMULATION_SOURCE_EXTENSIONS.includes(path.extname(filePath).toLowerCase()));

        if (filePaths.length === 0) {
            logError('Only VHDL and Verilog files can be added to the simulation sources!');
            return;
        }

        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        // Get vivado install bin path
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath === null) { return; }

        // Save the files, so vivado reads the current content
        for (const document of vscode.workspace.textDocuments) {
            if (document.isDirty && filePaths.some(filePath => xpr.isSamePath(filePath, document.uri.fsPath))) {
                await document.save();
            }
        }

        if (!await vivado.addFilesToSimulationSources(context, activeProject, vivadoPath, filePaths)) { return; }

        refreshProjectData(context);
        vscode.window.showInformationMessage(filePaths.length === 1 ? 'Added file to the simulation sources of the active project!' : 'Added files to the simulation sources of the active project!');
    });
}
