import * as vscode from 'vscode';
import * as cp from 'child_process';

// Import custom libs
import * as vhdlLang from './../lib/VhdlLang';
import { logError } from './../lib/LogUtils';

import { outputChannel } from '../extension';

/**
 * @brief Creates a formatter for vhdl files using vhdl_lang
 */
export function getFormatter(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.languages.registerDocumentFormattingEditProvider('vhdl', {
        async provideDocumentFormattingEdits(document: vscode.TextDocument): Promise<vscode.TextEdit[]> {
            const edits: vscode.TextEdit[] = [];

            const pathToBin: string | null = vhdlLang.getVhdlLangPath(context);

            if (pathToBin === null || !vhdlLang.checkForVhdlLang(context)) {
                logError('No VHDL_lang executable found! Trying to download VHDL_lang!');
                vhdlLang.checkDownloadVhdlLang(context);
                return edits;
            }

            // Save document before formatting it
            if (!(await document.save())) {
                logError('Failed to save open document! Please save manually and try again!');
                return edits;
            }

            const fullRange: vscode.Range = new vscode.Range(0, 0, document.lineCount, 0);
            const execString: string = '"' + pathToBin + '" --format "' + document.uri.fsPath + '"';

            const formattedFile: string | null = await new Promise<string | null>((resolve) => {
                cp.execFile(pathToBin, ['--format', document.uri.fsPath], { maxBuffer: 64 * 1024 * 1024 }, (err, stdout) => {
                    if (err) {
                        console.error('Error while executing "' + execString + '"!\nerror dump:\n' + stdout.toString());
                        outputChannel.appendLine('Error while executing "' + execString + '"!\nerror dump:\n' + stdout.toString());

                        vscode.window.showErrorMessage('You can\'t format a file with broken syntax! Fix syntax before formatting file! Check output to see error!');
                        outputChannel.show();

                        resolve(null);
                        return;
                    }

                    resolve(stdout.toString());
                });
            });

            if (formattedFile === null) { return edits; }

            edits.push(vscode.TextEdit.replace(fullRange, formattedFile));

            return edits;
        }
    });
}
