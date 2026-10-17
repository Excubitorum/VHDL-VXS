import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';

import { ForgejoRelease, getVsixUrl, isNewerVersion } from './VersionUtils';
import { logError, logInfo } from './LogUtils';

// The releases (with the .vsix package) are published by the release workflow of the repository
export const RELEASE_API_URL: string = 'https://git.wend.pro/api/v1/repos/excubitor/VHDL_VXS/releases/latest';

type UpdateMode = 'install' | 'notify' | 'off';

// Only one check at a time
let checkRunning: boolean = false;

/**
 * @brief Gets the latest release of the extension
 *
 * @returns The release or null if there is none or the request failed
 */
async function getLatestRelease(): Promise<ForgejoRelease | null> {
    const response = await fetch(RELEASE_API_URL, { headers: { accept: 'application/json' } });
    if (response.status === 404) { return null; }
    if (!response.ok) { throw new Error('Got ' + response.status + ' while fetching the latest release'); }

    return (await response.json()) as ForgejoRelease;
}

/**
 * @brief Downloads the .vsix package of a release and installs it
 *
 * @param context The context form where the function was ran
 * @param version The version of the release
 * @param url The download URL of the .vsix package
 */
async function installRelease(context: vscode.ExtensionContext, version: string, url: string): Promise<void> {
    const response = await fetch(url);
    if (!response.ok || response.body === null) { throw new Error('Got ' + response.status + ' while downloading ' + url); }

    const folder: string = context.globalStorageUri.fsPath;
    fs.mkdirSync(folder, { recursive: true });
    const vsixPath: string = path.join(folder, 'vhdl-vxs-' + version + '.vsix');

    try {
        await pipeline(Readable.fromWeb(response.body as import('stream/web').ReadableStream), fs.createWriteStream(vsixPath));
        await vscode.commands.executeCommand('workbench.extensions.installExtension', vscode.Uri.file(vsixPath));
    }
    finally {
        fs.rmSync(vsixPath, { force: true });
    }

    logInfo('VHDL-VXS ' + version + ' installed', false);
    const reload: string | undefined = await vscode.window.showInformationMessage(
        'VHDL-VXS ' + version + ' was installed. Reload the window to use it.', 'Reload Window');
    if (reload !== undefined) { await vscode.commands.executeCommand('workbench.action.reloadWindow'); }
}

/**
 * @brief Checks if a newer version of the extension is released and installs it (or asks to install it, depending
 * on the setting vhdl-vxs.autoUpdate)
 *
 * @param context The context form where the function was ran
 * @param manual True if the check was started by the user: the result is always shown and the update is installed
 */
export async function checkForUpdate(context: vscode.ExtensionContext, manual: boolean = false): Promise<void> {
    const mode: UpdateMode = vscode.workspace.getConfiguration('vhdl-vxs').get<UpdateMode>('autoUpdate', 'install');
    if ((!manual && mode === 'off') || checkRunning) { return; }

    checkRunning = true;
    try {
        const current: string = context.extension.packageJSON.version;
        const release: ForgejoRelease | null = await getLatestRelease();
        const url: string | null = release === null ? null : getVsixUrl(release);

        if (release === null || url === null || !isNewerVersion(release.tag_name, current)) {
            if (manual) { logInfo('VHDL-VXS ' + current + ' is up to date'); }
            return;
        }

        const version: string = release.tag_name.replace(/^v/, '');

        if (!manual && mode === 'notify') {
            const install: string | undefined = await vscode.window.showInformationMessage(
                'VHDL-VXS ' + version + ' is available (installed: ' + current + ').', 'Install', 'Release Notes');
            if (install === 'Release Notes') { vscode.env.openExternal(vscode.Uri.parse(release.html_url)); }
            if (install !== 'Install') { return; }
        }

        await installRelease(context, version, url);
    }
    catch (err) {
        logError('Unable to update VHDL-VXS: ' + String(err), manual);
    }
    finally {
        checkRunning = false;
    }
}

/**
 * @brief Checks for updates in background when the extension is activated (not in the extension development host)
 *
 * @param context The context form where the function was ran
 */
export function setupAutoUpdate(context: vscode.ExtensionContext): void {
    if (context.extensionMode !== vscode.ExtensionMode.Production) { return; }
    checkForUpdate(context);
}
