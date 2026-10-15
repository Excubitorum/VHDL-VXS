import * as vscode from 'vscode';
import * as path from 'path';

// Import custom libs
import * as vivado from '../lib/VivadoUtils';
import * as pathUtils from '../lib/PathUtils';
import { logError } from '../lib/LogUtils';

import { refreshProjectData } from '../extension';

/**
 * @brief Command used to add the file currently open in the editor to the current project.
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.addFileToProject', async () => {
        const editor: vscode.TextEditor | undefined = vscode.window.activeTextEditor;

        // Check if editor is opened
        if (editor === undefined) {
            logError('No open file!');
            return;
        }

        const filePath: string = path.normalize(editor.document.fileName);
        if (!vivado.SUPPORTED_SOURCE_EXTENSIONS.includes(path.extname(filePath).toLowerCase())) {
            logError('Only VHDL, Verilog and constraint (.xdc) files can be added to vivado projects!');
            return;
        }

        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        // Get vivado install bin path
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath === null) { return; }

        // Save the file, so vivado reads the current content
        await editor.document.save();

        if (!await vivado.addFilesToProject(context, activeProject, vivadoPath, [filePath])) { return; }

        refreshProjectData(context);
        vscode.window.showInformationMessage('Added file to active project!');
    });
}
