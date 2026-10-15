import * as vscode from 'vscode';
import * as path from 'path';

// Import custom libs
import * as vivado from './../lib/VivadoUtils';
import * as xpr from './../lib/XprUtils';
import * as pathUtils from './../lib/PathUtils';

import { refreshProjectData } from '../extension';

/**
 * @brief Command used in context menu to remove a file (or all selected files) from the current project.
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.removeFileFromProjectContext', async (uri: vscode.Uri, selectedUris?: vscode.Uri[]) => {
        const uris: vscode.Uri[] = selectedUris !== undefined && selectedUris.length > 0 ? selectedUris : [uri];
        const filePaths: string[] = uris.map(selectedUri => path.normalize(selectedUri.fsPath)).filter(filePath => vivado.SUPPORTED_SOURCE_EXTENSIONS.includes(path.extname(filePath).toLowerCase()));

        if (filePaths.length === 0) { return; }

        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        // Get vivado install bin path
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath === null) { return; }

        const project: xpr.vivadoProject | null = vivado.readVivadoProject(activeProject);
        if (project === null) { return; }

        const projectFiles: xpr.vivadoProjectFile[] = filePaths.flatMap(filePath => xpr.findProjectFiles(project, filePath));

        if (projectFiles.length === 0) {
            vscode.window.showInformationMessage(filePaths.length === 1 ? 'File wasn\'t part of project!' : 'Files weren\'t part of project!');
            return;
        }

        if (!await vivado.removeFilesFromProject(context, activeProject, vivadoPath, projectFiles)) { return; }

        refreshProjectData(context);
        vscode.window.showInformationMessage(projectFiles.length === 1 ? 'Removed file from active project!' : 'Removed files from active project!');
    });
}
