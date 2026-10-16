import * as vscode from 'vscode';
import { outputChannel } from '../extension';

/**
 * @brief Logs an error to the console and the output channel and shows it to the user
 *
 * @param message The error message
 * @param showUser If the message should be shown to the user as a notification
 */
export function logError(message: string, showUser: boolean = true): void {
    console.error(message);
    outputChannel.appendLine(message);
    if (showUser) { vscode.window.showErrorMessage(message); }
}

/**
 * @brief Logs a warning to the console and the output channel and shows it to the user
 *
 * @param message The warning message
 * @param showUser If the message should be shown to the user as a notification
 */
export function logWarning(message: string, showUser: boolean = true): void {
    console.warn(message);
    outputChannel.appendLine(message);
    if (showUser) { vscode.window.showWarningMessage(message); }
}

/**
 * @brief Logs an information to the console and the output channel and shows it to the user
 *
 * @param message The information message
 * @param showUser If the message should be shown to the user as a notification
 */
export function logInfo(message: string, showUser: boolean = true): void {
    console.log(message);
    outputChannel.appendLine(message);
    if (showUser) { vscode.window.showInformationMessage(message); }
}

/**
 * @brief Gets the current local time for messages, e.g. "14:03:27"
 */
export function getTimestamp(): string {
    const now: Date = new Date();
    return [now.getHours(), now.getMinutes(), now.getSeconds()].map(value => String(value).padStart(2, '0')).join(':');
}
