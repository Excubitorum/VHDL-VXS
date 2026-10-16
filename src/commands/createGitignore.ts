import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

// Import custom libs
import * as pathUtils from './../lib/PathUtils';
import { GITIGNORE_SECTIONS, gitignoreSection, mergeGitignore } from './../lib/GitignoreUtils';
import { logError, logInfo } from './../lib/LogUtils';

import { outputChannel } from '../extension';

/**
 * @brief Gets the folder of the .gitignore file: the root of the git repository containing the active project (or the
 * workspace), else the workspace folder.
 *
 * @param context The context form where the function was ran
 *
 * @returns The folder of the .gitignore file or null if no folder is opened
 */
function getGitignoreFolder(context: vscode.ExtensionContext): string | null {
    const workspacePath: string | null = pathUtils.getWorkspacePath();
    if (workspacePath === null) { return null; }

    const activeProject: string | null = pathUtils.getCurrentVivadoProject(context, false);
    let folder: string = activeProject !== null ? path.dirname(pathUtils.getAbsolutePath(activeProject)) : workspacePath;

    while (true) {
        if (fs.existsSync(path.join(folder, '.git'))) { return folder; }

        const parent: string = path.dirname(folder);
        if (parent === folder) { return workspacePath; }
        folder = parent;
    }
}

/**
 * @brief Command creates a .gitignore file for vivado projects or adds the missing entries to an existing one
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.createGitignore', async () => {
        const folder: string | null = getGitignoreFolder(context);
        if (folder === null) {
            logError('No folder is opened! Open the folder of your project to create a .gitignore file.');
            return;
        }

        const items: (vscode.QuickPickItem & { section: gitignoreSection })[] = GITIGNORE_SECTIONS.map(section => ({
            label: section.name,
            description: section.description,
            picked: true,
            section: section
        }));

        const selected = await vscode.window.showQuickPick(items, {
            canPickMany: true,
            title: 'Entries to add to .gitignore'
        });
        if (selected === undefined || selected.length === 0) { return; }

        const gitignorePath: string = path.join(folder, '.gitignore');
        const exists: boolean = fs.existsSync(gitignorePath);

        try {
            const content: string = exists ? fs.readFileSync(gitignorePath, 'utf8') : '';
            const result = mergeGitignore(content, selected.map(item => item.section));

            if (result.addedEntries === 0) {
                logInfo('"' + gitignorePath + '" already contains all selected entries!');
                return;
            }

            fs.writeFileSync(gitignorePath, result.content, 'utf8');
            outputChannel.appendLine((exists ? 'Added ' + result.addedEntries + ' entries to "' : 'Created "') + gitignorePath + '"');
        }
        catch (err) {
            console.warn(err);
            logError('Unable to write "' + gitignorePath + '": ' + String(err));
            return;
        }

        await vscode.window.showTextDocument(vscode.Uri.file(gitignorePath));
        logInfo(exists ? 'Added the missing vivado entries to the .gitignore file!' : 'Created a .gitignore file for vivado projects!');
    });
}
