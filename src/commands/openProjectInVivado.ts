import * as vscode from 'vscode';
import * as path from 'path';

// Import custom libs
import * as vivado from './../lib/VivadoUtils';
import * as pathUtils from './../lib/PathUtils';
import { logInfo } from './../lib/LogUtils';

/**
 * @brief Command opens the currently active project in the vivado GUI
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.openProjectInVivado', async () => {
        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        // Get vivado install bin path
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath === null) { return; }

        const projectFile: string = pathUtils.getAbsolutePath(activeProject);
        const command: string = vivado.quoteArgument(vivado.getVivadoExecutable(vivadoPath)) + ' -mode gui ' + vivado.quoteArgument(pathUtils.toTclPath(projectFile));

        vivado.startVivadoGui(command, path.dirname(projectFile));

        logInfo('Opening project "' + vivado.getProjectName(activeProject) + '" in vivado! Starting vivado can take a moment.');
    });
}
