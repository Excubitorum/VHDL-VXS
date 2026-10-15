import * as vscode from 'vscode';
import * as path from 'path';

// Import custom libs
import * as xsim from '../lib/XsimUtils';
import { logError } from '../lib/LogUtils';

import { currentXsimTestScriptDisplay } from '../extension';

/**
 * @brief Command used to select the XSim test script (tcl), that is executed by the simulator. If no script is selected,
 * the simulation runs for the time set in the settings.
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.selectXsimTestScript', async () => {
        if (!vscode.workspace.getConfiguration('vhdl-vxs').get('xsimFeatureFlag')) {
            logError('Feature isn\'t enabled!');
            return;
        }

        const runTime: string = xsim.getRunTime() ?? 'all';
        const availableTestScripts: string[] = await xsim.getAllTestScripts();

        const items: vscode.QuickPickItem[] = [
            { label: 'None', description: 'Run the simulation with "run ' + runTime + '"' },
            ...availableTestScripts.map(testScript => ({ label: testScript }))
        ];

        // Ask user to select a test script
        const selectedTestScript: vscode.QuickPickItem | undefined = await vscode.window.showQuickPick(items, { title: 'Select a XSim test script (tcl)' });
        if (selectedTestScript === undefined) { return; }

        // Update workspace storage
        if (selectedTestScript.label === 'None') {
            await context.workspaceState.update('vhdl-vxs.currentActiveXsimTestScript', undefined);
            currentXsimTestScriptDisplay.text = 'Test Script: None';
            return;
        }

        await context.workspaceState.update('vhdl-vxs.currentActiveXsimTestScript', selectedTestScript.label);
        currentXsimTestScriptDisplay.text = 'Test Script: ' + path.basename(selectedTestScript.label);
    });
}
