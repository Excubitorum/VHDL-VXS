import * as vscode from 'vscode';
import * as path from 'path';
import * as pathUtils from './PathUtils';
import * as vivado from './VivadoUtils';
import * as messageUtils from './MessageUtils';
import { getTimestamp, logInfo, logWarning } from './LogUtils';

/**
 * @brief Gets the number of jobs used for vivado runs from the settings
 */
function getJobs(): number {
    const jobs: number = vscode.workspace.getConfiguration('vhdl-vxs').get<number>('vivadoJobs') ?? 4;
    return Math.max(1, Math.floor(jobs));
}

/**
 * @brief Prepares the files vivado writes the messages of a session to (shown in the messages view)
 *
 * @returns The files or undefined if the folder of the files can't be created, vivado is started without them
 */
function getMessageFiles(projectFile: string, session: messageUtils.vivadoSession): messageUtils.sessionFiles | undefined {
    try {
        return messageUtils.prepareSessionFiles(projectFile, session);
    }
    catch (err) {
        logWarning('Unable to create the folder for the messages of vivado! ' + String(err), false);
        return undefined;
    }
}

/**
 * @brief Runs all support function to compile a vivado project (synthesis, implementation and bitstream) and start a terminal with running compilation
 *
 * @param context Context from where the command was ran
 * @param currentProjectPath Path to the currently selected project
 * @param vivadoBinPath Path to the users vivado installation, where the binaries reside
 */
export function compileVivadoProject(context: vscode.ExtensionContext, currentProjectPath: string, vivadoBinPath: string): void {
    const totalProjectPath: string = pathUtils.getAbsolutePath(currentProjectPath);
    const messageFiles: messageUtils.sessionFiles | undefined = getMessageFiles(totalProjectPath, 'compile');
    const scriptCmd: string = vivado.getVivadoCommand(vivadoBinPath, vivado.getScriptPath(context, 'compile.tcl'), [pathUtils.toTclPath(totalProjectPath), String(getJobs())], 'batch', messageFiles);

    vivado.runInTerminal('Vivado Compilation', path.dirname(totalProjectPath), scriptCmd);

    logInfo('Started compilation in terminal at ' + getTimestamp() + '!', false);
}

/**
 * @brief Runs all support function to analyse and elaborate a vivado project and start a terminal with running analysis
 *
 * @param context Context from where the command was ran
 * @param currentProjectPath Path to the currently selected project
 * @param vivadoBinPath Path to the users vivado installation, where the binaries reside
 */
export function analyseVivadoProject(context: vscode.ExtensionContext, currentProjectPath: string, vivadoBinPath: string): void {
    const totalProjectPath: string = pathUtils.getAbsolutePath(currentProjectPath);
    const messageFiles: messageUtils.sessionFiles | undefined = getMessageFiles(totalProjectPath, 'analysis');
    const scriptCmd: string = vivado.getVivadoCommand(vivadoBinPath, vivado.getScriptPath(context, 'analysis.tcl'), [pathUtils.toTclPath(totalProjectPath)], 'batch', messageFiles);

    vivado.runInTerminal('Vivado Compilation', path.dirname(totalProjectPath), scriptCmd);

    logInfo('Started analysis and elaboration in terminal at ' + getTimestamp() + '!', false);
}
