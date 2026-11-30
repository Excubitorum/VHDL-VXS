import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';

import { ForgejoRelease, getInstallSource, getVsixUrl, isNewerVersion } from './VersionUtils';
import { logError, logInfo, logWarning } from './LogUtils';

// The releases (with the .vsix package) are published by the release workflow of the repository
export const RELEASE_API_URL: string = 'https://git.wend.pro/api/v1/repos/excubitor-pub/VHDL_VXS/releases/latest';

// ID of the extension before it was published in the Marketplace (publisher "local", installed from the releases)
const LEGACY_EXTENSION_ID: string = 'local.vhdl-vxs';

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
    // Installations from the Marketplace or Open VSX are updated by VS Code (a .vsix would turn off these updates)
    if (isInstalledFromGallery(context)) {
        if (manual) {
            logInfo('VHDL-VXS ' + context.extension.packageJSON.version + ' was installed from the extension marketplace and is updated by VS Code');
            await vscode.commands.executeCommand('workbench.extensions.action.checkForUpdates');
        }
        return;
    }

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

/**
 * @brief Checks if the extension was installed from the Marketplace or Open VSX (read from the extensions.json of VS Code,
 * which isn't part of the API)
 *
 * @param context The context form where the function was ran
 *
 * @returns True if it was installed from a gallery, false if from a .vsix file or if it's unknown
 */
function isInstalledFromGallery(context: vscode.ExtensionContext): boolean {
    try {
        const extensionsJson: string = fs.readFileSync(path.join(path.dirname(context.extensionPath), 'extensions.json'), 'utf8');
        return getInstallSource(extensionsJson, path.basename(context.extensionPath), context.extension.id) === 'gallery';
    }
    catch {
        return false;
    }
}

/**
 * @brief Removes the extension with the old ID (publisher "local") if it's still installed: the releases with the new ID
 * are installed next to it (also by its own updates) and both register the same commands and views
 *
 * @param context The context form where the function was ran
 *
 * @returns True if the old extension is active, this extension must not be activated until the window is reloaded
 */
export function removeLegacyExtension(context: vscode.ExtensionContext): boolean {
    if (context.extension.id.toLowerCase() === LEGACY_EXTENSION_ID) { return false; }
    if (vscode.extensions.getExtension(LEGACY_EXTENSION_ID) === undefined) { return false; }

    // The extension development host uses the extensions of the user, they are not changed from there
    if (context.extensionMode !== vscode.ExtensionMode.Production) {
        logWarning('VHDL-VXS isn\'t activated: uninstall or disable the extension ' + LEGACY_EXTENSION_ID + ' (old ID of VHDL-VXS) first');
        return true;
    }

    uninstallLegacyExtension(context);
    return true;
}

/**
 * @brief Uninstalls the extension with the old ID and offers to reload the window
 *
 * @param context The context form where the function was ran
 */
async function uninstallLegacyExtension(context: vscode.ExtensionContext): Promise<void> {
    try {
        await vscode.commands.executeCommand('workbench.extensions.uninstallExtension', LEGACY_EXTENSION_ID);
    }
    catch (err) {
        logError('VHDL-VXS is now published as ' + context.extension.id + ', but the old installation (' + LEGACY_EXTENSION_ID
            + ') could not be uninstalled: ' + String(err) + '. Uninstall it in the extensions view and reload the window.');
        return;
    }

    logInfo('Uninstalled ' + LEGACY_EXTENSION_ID + ' (old ID of VHDL-VXS)', false);
    const reload: string | undefined = await vscode.window.showInformationMessage(
        'VHDL-VXS is now published as ' + context.extension.id + ' and the old installation (' + LEGACY_EXTENSION_ID + ') was removed. '
        + 'Reload the window to use it (select the Vivado project and the testbench again).', 'Reload Window');
    if (reload !== undefined) { await vscode.commands.executeCommand('workbench.action.reloadWindow'); }
}
