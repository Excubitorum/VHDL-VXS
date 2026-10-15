import * as vscode from 'vscode';
import * as os from 'os';

// Import custom libs
import * as vivado from './../lib/VivadoUtils';
import * as pathUtils from './../lib/PathUtils';

import { outputChannel } from '../extension';

/**
 * @brief Command that connects and prints device and software information required in bug reports
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.genDebugDevInfo', async () => {
        outputChannel.appendLine('\nCollected debug information: ');
        outputChannel.appendLine('* OS: ' + process.platform + ' (' + os.release() + ')');
        outputChannel.appendLine('* VS Code version: ' + vscode.version);
        outputChannel.appendLine('* Extension version: ' + context.extension.packageJSON.version);

        // Get vivado install bin path
        const vivadoPath: string | null = pathUtils.getVivadoBinPath(false);
        if (vivadoPath === null) {
            outputChannel.appendLine('* Vivado version: not (correctly) configured');
        }
        else {
            outputChannel.appendLine('* Vivado path: ' + vivadoPath);
            outputChannel.appendLine('* Vivado version: ' + await vivado.checkVivadoVersion(vivadoPath));
        }

        outputChannel.show();
    });
}
