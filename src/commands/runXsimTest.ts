import * as vscode from 'vscode';

// Import custom libs
import * as testCommands from './../lib/TestCommands';
import * as pathUtils from './../lib/PathUtils';
import { logError } from './../lib/LogUtils';

/**
 * @brief Command used to run the tests of the selected XSim testbench
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.runXsimTest', async () => {
        if (!vscode.workspace.getConfiguration('vhdl-vxs').get('xsimFeatureFlag')) {
            logError('Feature isn\'t enabled!');
            return;
        }

        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        // Get selected testbench
        const testbench: string | null = pathUtils.getCurrentXsimTestbench(context);
        if (testbench === null) { return; }

        // Get selected test script, if no script is selected the simulation runs for the configured time
        const testScript: string | null = pathUtils.getCurrentXsimTestScript(context);

        // Get vivado install bin path
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath === null) { return; }

        await testCommands.runXsimTest(context, activeProject, testbench, testScript, vivadoPath);
    });
}
