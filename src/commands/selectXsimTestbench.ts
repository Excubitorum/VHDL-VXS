import * as vscode from 'vscode';

// Import custom libs
import * as vivado from './../lib/VivadoUtils';
import * as xpr from './../lib/XprUtils';
import * as xsim from './../lib/XsimUtils';
import * as pathUtils from './../lib/PathUtils';
import { logError } from './../lib/LogUtils';

import { currentXsimTestbenchDisplay } from '../extension';

/**
 * @brief Command used to select the testbench of the active vivado project, that is simulated with XSim
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.selectXsimTestbench', async () => {
        if (!vscode.workspace.getConfiguration('vhdl-vxs').get('xsimFeatureFlag')) {
            logError('Feature isn\'t enabled!');
            return;
        }

        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        const project: xpr.vivadoProject | null = vivado.readVivadoProject(activeProject);
        if (project === null) { return; }

        const availableTestbenches: xsim.TestbenchQuickPickItem[] = xsim.getTestbenchCandidates(project);

        // Check if there are any testbenches in the project
        if (availableTestbenches.length === 0) {
            logError('There are no testbenches in the simulation sources of the active project! Add a testbench to the project first.');
            return;
        }

        // Ask user to select a testbench
        const selectedTestbench: xsim.TestbenchQuickPickItem | undefined = await vscode.window.showQuickPick(availableTestbenches, { title: 'Select a testbench' });
        if (selectedTestbench === undefined) { return; }

        // Update UI elements and update workspace storage
        await context.workspaceState.update('vhdl-vxs.currentActiveXsimTestbench', selectedTestbench.testbench);
        currentXsimTestbenchDisplay.text = 'XSim: ' + selectedTestbench.testbench;
    });
}
