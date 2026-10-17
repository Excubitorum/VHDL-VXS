import * as vscode from 'vscode';

import { vivadoMessagesView } from '../extension';

/**
 * @brief Command used to read the messages shown in the messages view again.
 */
export function getCommand(): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.refreshMessages', () => {
        vivadoMessagesView.refresh(true);
    });
}
