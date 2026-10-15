import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import * as cp from 'child_process';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import extract from 'extract-zip';
import { outputChannel } from '../extension';
import { logError, logInfo } from './LogUtils';

// Names of releases
const WIN32_FILE_NAME = 'vhdl_lang-x86_64-pc-windows-msvc.zip';
const LINUX_FILE_NAME = 'vhdl_lang-x86_64-unknown-linux-gnu.zip';

type GitHubReleaseJson = {
    tag_name: string;
}

/**
 * @brief Gets the name of the vhdl_lang binary for the current platform
 *
 * @returns The binary name or null if the platform isn't supported
 */
function getBinaryName(): string | null {
    switch (process.platform) {
        case 'win32':
            return 'vhdl_lang.exe';

        case 'linux':
            return 'vhdl_lang';

        default:
            logError('Your platform isn\'t supported by vhdl_lang!');
            return null;
    }
}

/**
 * @brief Gets the path to the vhdl_lang binary stored in the extension path
 *
 * @param context The context form where the function was ran
 *
 * @returns The path to the binary or null if the platform isn't supported
 */
export function getVhdlLangPath(context: vscode.ExtensionContext): string | null {
    const binaryName: string | null = getBinaryName();
    if (binaryName === null) { return null; }

    return path.join(context.extensionPath, 'res', binaryName);
}

/**
 * @brief Function checks if a vhdl_lang binary is present in extension path
 *
 * @param context The context form where the function was ran
 *
 * @returns Boolean based on if binary is present
 */
export function checkForVhdlLang(context: vscode.ExtensionContext): boolean {
    const pathToVhdlLang: string | null = getVhdlLangPath(context);
    if (pathToVhdlLang === null) { return false; }

    // Check if VHDL_lang binary is present
    return fs.existsSync(pathToVhdlLang);
}

/**
 * @brief Function that get the version of the local vhdl_lang binary
 *
 * @param context The context form where the function was ran
 *
 * @returns Version number of vhdl_lang
 */
export async function getVhdlLangVersion(context: vscode.ExtensionContext): Promise<string> {
    const pathToVhdlLang: string | null = getVhdlLangPath(context);
    if (pathToVhdlLang === null) { return ''; }

    // Get version from binary
    return new Promise<string>((resolve) => {
        cp.execFile(pathToVhdlLang, ['--version'], (err, stdout) => {
            if (err) {
                logError('Error while executing "' + pathToVhdlLang + ' --version"! ' + String(err));
                resolve('');
                return;
            }

            resolve(stdout.toString().replace('vhdl_lang ', '').trim());
        });
    });
}

/**
 * @brief Function that get the version of the most current vhdl_lang binary from GitHub
 *
 * @returns Version number of vhdl_lang
 */
export async function getLatestReleaseFromGithub(): Promise<string | null> {
    try {
        // Get latest tag from GitHub API
        const response = await fetch('https://api.github.com/repos/VHDL-LS/rust_hdl/releases/latest');

        // Check if request was successful
        if (response.status !== 200) {
            return null;
        }

        // Parse data and return tag name
        const data: GitHubReleaseJson = (await response.json()) as GitHubReleaseJson;
        return data.tag_name.replace('v', '');
    }
    catch (err) {
        console.warn('Unable to fetch latest vhdl_lang release: ' + String(err));
        outputChannel.appendLine('Unable to fetch latest vhdl_lang release: ' + String(err));
        return null;
    }
}

/**
 * @brief Downloads, unpacks and overwrites the vhdl_lang binary stored in extension path
 *
 * @param context The context form where the function was ran
 */
export async function getVhdlLangExecutable(context: vscode.ExtensionContext): Promise<void> {
    const binaryName: string | null = getBinaryName();
    if (binaryName === null) { return; }

    // Base url for download
    const downloadUrl: string = 'https://github.com/VHDL-LS/rust_hdl/releases/latest/download/';
    const fileName: string = process.platform === 'win32' ? WIN32_FILE_NAME : LINUX_FILE_NAME;

    logInfo('Downloading VHDL_lang!');

    const pathToVhdlLang = path.join(context.extensionPath, 'res', binaryName);

    // Generate path for zip file to download
    const pathToZip: string = path.join(context.extensionPath, 'res', 'vhdl_lang.zip');
    const extractTargetDir = path.join(context.extensionPath, 'res', 'vhdl_lang_extracted');

    console.log('Downloading VHDL_lang release to "' + pathToZip + '"!');
    outputChannel.appendLine('Downloading VHDL_lang release to "' + pathToZip + '"!');

    try {
        // Delete old version of zip file
        if (fs.existsSync(pathToZip)) { fs.rmSync(pathToZip); }

        // Request file from server
        const response = await fetch(downloadUrl + fileName);

        console.log('Got ' + response.status + ' while fetching for VHDL_lang!');
        outputChannel.appendLine('Got ' + response.status + ' while fetching for VHDL_lang!');

        // Check request was successful
        if (response.status !== 200 || response.body === null) {
            logError('Error while downloading VHDL_lang! Try again later!');
            return;
        }

        // Write file to fs
        await pipeline(Readable.fromWeb(response.body as import('stream/web').ReadableStream), fs.createWriteStream(pathToZip));

        // Delete old unpacked folder
        if (fs.existsSync(extractTargetDir)) { fs.rmSync(extractTargetDir, { recursive: true }); }

        console.log('Extracting VHDL_lang to "' + extractTargetDir + '"!');
        outputChannel.appendLine('Extracting VHDL_lang to "' + extractTargetDir + '"!');

        // Unpack downloaded zip
        await extract(pathToZip, { dir: extractTargetDir });

        // Removed now unused zip file
        fs.rmSync(pathToZip);

        // Generate paths for VHDL_lang binary
        const pathToBin = path.join(extractTargetDir, fileName.replace('.zip', ''), 'bin', binaryName);

        console.log('Copying binary from "' + pathToBin + '" to "' + pathToVhdlLang + '"!');
        outputChannel.appendLine('Copying binary from "' + pathToBin + '" to "' + pathToVhdlLang + '"!');

        // Copy binary and remove no longer used unpacked folder
        fs.cpSync(pathToBin, pathToVhdlLang);
        fs.rmSync(extractTargetDir, { recursive: true });

        if (process.platform !== 'win32') { fs.chmodSync(pathToVhdlLang, 0o755); }
    }
    catch (err) {
        logError('Error while downloading VHDL_lang! ' + String(err));
        return;
    }

    logInfo('Finished downloading VHDL_lang!');
}

/**
 * @brief Checks the local and remote version of vhdl_lang and updates binary is needed
 *
 * @param context The context form where the function was ran
 */
export async function checkDownloadVhdlLang(context: vscode.ExtensionContext): Promise<void> {
    if (!checkForVhdlLang(context)) {
        // Download vhdl_lang version
        await getVhdlLangExecutable(context);
        return;
    }

    // Get local and remote version numbers
    const localVersion: string = await getVhdlLangVersion(context);
    const remoteVersion: string | null = await getLatestReleaseFromGithub();

    // Check if vhdl_lang version matched with remote version
    if (remoteVersion === null || localVersion === remoteVersion) { return; }

    // Download new vhdl_lang version
    await getVhdlLangExecutable(context);
}
