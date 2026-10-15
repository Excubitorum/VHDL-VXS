import * as vscode from 'vscode';
import * as path from 'path';

// Import custom libs
import * as vivado from './../lib/VivadoUtils';
import * as xpr from './../lib/XprUtils';
import * as pathUtils from './../lib/PathUtils';
import { logError } from './../lib/LogUtils';

import { refreshProjectData } from '../extension';

/**
 * @brief Command used to remove the file currently open in the editor from the current project.
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.removeFileFromProject', async () => {
        const editor: vscode.TextEditor | undefined = vscode.window.activeTextEditor;

        // Check if editor is opened
        if (editor === undefined) {
            logError('No open file!');
            return;
        }

        const filePath: string = path.normalize(editor.document.fileName);
        if (!vivado.SUPPORTED_SOURCE_EXTENSIONS.includes(path.extname(filePath).toLowerCase())) {
            logError('Only VHDL, Verilog and constraint (.xdc) files can be removed from vivado projects!');
            return;
        }

        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        // Get vivado install bin path
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath === null) { return; }

        const project: xpr.vivadoProject | null = vivado.readVivadoProject(activeProject);
        if (project === null) { return; }

        const projectFiles: xpr.vivadoProjectFile[] = xpr.findProjectFiles(project, filePath);

        if (projectFiles.length === 0) {
            vscode.window.showInformationMessage('File wasn\'t part of project!');
            return;
        }

        if (!await vivado.removeFilesFromProject(context, activeProject, vivadoPath, projectFiles)) { return; }

        refreshProjectData(context);
        vscode.window.showInformationMessage('Removed file from active project!');
    });
}
