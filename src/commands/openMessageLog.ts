import * as vscode from 'vscode';

import { vivadoMessagesView } from '../extension';

/**
 * @brief Command of the context menu of the messages view, opens the log of the run or step of the clicked message. The key of
 * the group is part of the context of the clicked row, which is set by the webview of the messages view (res/messages.js).
 */
export function getCommand(): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.openMessageLog', async (row?: { key?: string }) => {
        if (row?.key !== undefined) { await vivadoMessagesView.openLog(row.key); }
    });
}
