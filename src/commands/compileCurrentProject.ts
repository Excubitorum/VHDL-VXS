import * as vscode from 'vscode';

// Import custom libs
import * as compileCommands from './../lib/CompileCommand';
import * as pathUtils from './../lib/PathUtils';

/**
 * @brief Commands runs a tcl script in vivado that will compile (synthesis, implementation and bitstream) the currently active project.
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.compileCurrentProject', async () => {
        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        // Get vivado install bin path
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath === null) { return; }

        // Run compile command
        compileCommands.compileVivadoProject(context, activeProject, vivadoPath);
    });
}
