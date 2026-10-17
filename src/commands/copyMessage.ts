import * as vscode from 'vscode';

/**
 * @brief Command of the context menu of the messages view, copies the clicked message (in the format of the log) or group.
 * The text is part of the context of the clicked row, which is set by the webview of the messages view (res/messages.js).
 */
export function getCommand(): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.copyMessage', async (row?: { text?: string }) => {
        if (row?.text !== undefined) { await vscode.env.clipboard.writeText(row.text); }
    });
}
