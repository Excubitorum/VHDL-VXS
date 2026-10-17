import * as vscode from 'vscode';

// Import custom libs
import * as updateUtils from './../lib/UpdateUtils';

/**
 * @brief Command used to check for a newer release of the extension and install it.
 *
 * @param context The context form where the function was ran
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.checkForUpdate', () => updateUtils.checkForUpdate(context, true));
}
