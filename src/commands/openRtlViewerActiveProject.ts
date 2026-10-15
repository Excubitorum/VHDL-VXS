import * as vscode from 'vscode';
import * as path from 'path';

// Import custom libs
import * as vivado from './../lib/VivadoUtils';
import * as pathUtils from './../lib/PathUtils';
import { logInfo } from './../lib/LogUtils';

/**
 * @brief Command opens the vivado rtl viewer (schematic of the elaborated design) for currently active project
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.openRtlViewerActiveProject', async () => {
        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        // Get vivado install bin path
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath === null) { return; }

        const projectFile: string = pathUtils.getAbsolutePath(activeProject);

        // Start vivado GUI with elaborated design
        const command: string = vivado.getVivadoCommand(vivadoPath, vivado.getScriptPath(context, 'rtl_viewer.tcl'), [pathUtils.toTclPath(projectFile)], 'gui');
        vivado.startVivadoGui(command, path.dirname(projectFile));

        logInfo('Opening RTL Viewer for project "' + vivado.getProjectName(activeProject) + '"! Starting vivado can take a moment.');
    });
}
