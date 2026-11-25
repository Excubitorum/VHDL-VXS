import * as vscode from 'vscode';
import * as cp from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

// Import custom libs
import * as vhdlLang from './../lib/VhdlLang';
import * as formatting from './../lib/VhdlFormatting';
import { logError } from './../lib/LogUtils';

import { outputChannel } from '../extension';

/**
 * @brief Gets the value of a setting, if the user has set it (the default value of the setting is ignored)
 */
function getSetValue(settings: vscode.WorkspaceConfiguration, key: string): unknown {
    const inspected = settings.inspect<unknown>(key);
    return inspected?.workspaceFolderValue ?? inspected?.workspaceValue ?? inspected?.globalValue;
}

/**
 * @brief Reads the formatter options from the settings (vhdl-vxs.formatter.*). If a setting isn't set, the setting of the archived
 * "VHDL Formatter" extension (vhdl.formatter.*) with the same name is used, so its configuration can be kept (VHDL-QQS issue #65).
 *
 * @param document The document that is formatted
 *
 * @returns The formatter options
 */
function getFormatterOptions(document: vscode.TextDocument): formatting.formatterOptions {
    const settings: vscode.WorkspaceConfiguration = vscode.workspace.getConfiguration('vhdl-vxs.formatter', document);
    const legacySettings: vscode.WorkspaceConfiguration = vscode.workspace.getConfiguration('vhdl.formatter', document);
    const defaults: formatting.formatterOptions = formatting.DEFAULT_FORMATTER_OPTIONS;

    const getValue = (key: string): unknown => getSetValue(settings, key) ?? getSetValue(legacySettings, key) ?? settings.get<unknown>(key);

    const getBoolean = (key: string, defaultValue: boolean): boolean => {
        const value: unknown = getValue(key);
        return typeof value === 'boolean' ? value : defaultValue;
    };

    // The values are compared case insensitive, the archived extension used e.g. "local" instead of "Local"
    const getEnum = <T extends string>(key: string, values: T[], defaultValue: T): T => {
        const value: unknown = getValue(key);
        return values.find(allowed => typeof value === 'string' && allowed.toLowerCase() === value.toLowerCase()) ?? defaultValue;
    };

    const caseValues: formatting.caseOption[] = ['UpperCase', 'LowerCase', 'DefaultCase', 'KeepCase'];
    const newLineValues: formatting.newLineOption[] = ['NewLine', 'NoNewLine', 'None'];

    return {
        insertFinalNewline: getBoolean('insertFinalNewline', defaults.insertFinalNewline),
        alignAll: getBoolean('align.all', defaults.alignAll),
        alignPort: getBoolean('align.port', defaults.alignPort),
        alignGeneric: getBoolean('align.generic', defaults.alignGeneric),
        alignFunction: getBoolean('align.function', defaults.alignFunction),
        alignProcedure: getBoolean('align.procedure', defaults.alignProcedure),
        alignMode: getEnum('align.mode', ['Local', 'Global'], defaults.alignMode),
        keywordCase: getEnum('case.keyword', caseValues, defaults.keywordCase),
        typeNameCase: getEnum('case.typename', caseValues, defaults.typeNameCase),
        newLinePort: getEnum('newline.port', newLineValues, defaults.newLinePort),
        newLineGeneric: getEnum('newline.generic', newLineValues, defaults.newLineGeneric),
        newLineAggregate: getBoolean('newline.aggregate', defaults.newLineAggregate)
    };
}

/**
 * @brief Creates a formatter for vhdl files using vhdl_lang, the formatter options are applied to the output of vhdl_lang
 */
export function getFormatter(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.languages.registerDocumentFormattingEditProvider('vhdl', {
        async provideDocumentFormattingEdits(document: vscode.TextDocument): Promise<vscode.TextEdit[]> {
            const edits: vscode.TextEdit[] = [];

            // VHDL_lang is downloaded the first time a file is formatted, errors of the download are shown by getVhdlLang
            const pathToBin: string | null = await vhdlLang.getVhdlLang(context);

            if (pathToBin === null) {
                logError('No VHDL_lang executable available, the file isn\'t formatted!', false);
                return edits;
            }

            const fullRange: vscode.Range = new vscode.Range(0, 0, document.lineCount, 0);

            // VHDL_lang formats files, so the content of the editor is written to a temporary file. The document isn't saved
            // before formatting: with editor.formatOnSave the formatter runs while the document is saved.
            const fileName: string = path.basename(document.uri.fsPath);
            let tempDir: string;

            try {
                tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vhdl-vxs-format-'));
            }
            catch (err) {
                logError('Unable to create a temporary file for formatting! ' + String(err));
                return edits;
            }

            const tempFile: string = path.join(tempDir, /\.vhdl?$/i.test(fileName) ? fileName : fileName + '.vhd');
            const execString: string = '"' + pathToBin + '" --format "' + document.uri.fsPath + '"';

            const formattedFile: string | null = await new Promise<string | null>((resolve) => {
                try {
                    // VHDL_lang reads files as ISO-8859-1 (like the VHDL standard) and prints UTF-8, so the temporary file
                    // has to be Latin-1, otherwise umlauts are encoded twice ("ü" becomes "Ã¼")
                    fs.writeFileSync(tempFile, document.getText(), 'latin1');
                }
                catch (err) {
                    logError('Unable to create a temporary file for formatting! ' + String(err));
                    resolve(null);
                    return;
                }

                cp.execFile(pathToBin, ['--format', tempFile], { maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
                    if (err) {
                        // VHDL_lang prints syntax errors to stdout, they refer to the document instead of the temporary file
                        const errorDump: string = (stdout.toString() + stderr.toString()).replaceAll(tempFile, document.uri.fsPath) || String(err);

                        console.error('Error while executing "' + execString + '"!\nerror dump:\n' + errorDump);
                        outputChannel.appendLine('Error while executing "' + execString + '"!\nerror dump:\n' + errorDump);

                        vscode.window.showErrorMessage('You can\'t format a file with broken syntax! Fix syntax before formatting file! Check output to see error!');
                        outputChannel.show();

                        resolve(null);
                        return;
                    }

                    resolve(stdout.toString());
                });
            }).finally(() => fs.rmSync(tempDir, { recursive: true, force: true }));

            if (formattedFile === null) { return edits; }

            // Apply the formatter options, if this fails the output of vhdl_lang is used
            let result: string = formattedFile;

            try {
                result = formatting.applyFormatterOptions(document.getText(), formattedFile, getFormatterOptions(document));
            }
            catch (err) {
                logError('Unable to apply the formatter settings, the file is formatted without them! ' + String(err));
            }

            edits.push(vscode.TextEdit.replace(fullRange, result));

            return edits;
        }
    });
}
