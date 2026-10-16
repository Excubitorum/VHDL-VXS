import * as vscode from 'vscode';
import * as fs from 'fs';

// Import custom libs
import * as vivado from './../lib/VivadoUtils';
import * as xpr from './../lib/XprUtils';
import * as pathUtils from './../lib/PathUtils';
import { getTimestamp, logError, logInfo } from './../lib/LogUtils';

/**
 * @brief Checks if a source file of the project was changed after the bitstream was generated
 *
 * @param project The vivado project
 * @param bitstreamPath Path to the bitstream
 *
 * @returns True if the bitstream is older than a source file
 */
function isBitstreamOutdated(project: xpr.vivadoProject, bitstreamPath: string): boolean {
    const bitstreamTime: number = fs.statSync(bitstreamPath).mtimeMs;

    for (const fileSet of project.fileSets) {
        if (fileSet.type !== 'DesignSrcs' && fileSet.type !== 'Constrs') { continue; }

        for (const file of fileSet.files) {
            if (fs.existsSync(file.path) && fs.statSync(file.path).mtimeMs > bitstreamTime) {
                return true;
            }
        }
    }

    return false;
}

/**
 * @brief Command programs the fpga with the bitstream of the currently active and compiled project. Depending on the settings the
 * device is programmed directly in a terminal or the vivado hardware manager is opened.
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.openProgrammerActiveProject', async () => {
        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        // Get vivado install bin path
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath === null) { return; }

        const project: xpr.vivadoProject | null = vivado.readVivadoProject(activeProject);
        if (project === null) { return; }

        // Get full path of programming file and check if it exists (if project was compiled)
        const bitstreamPath: string | null = vivado.getBitstreamPath(project);

        if (bitstreamPath === null) {
            logError('No compiled project found! Compile project before opening programmer!');
            return;
        }

        // Warn the user if the sources changed after the compilation
        if (isBitstreamOutdated(project, bitstreamPath)) {
            const selection: string | undefined = await vscode.window.showWarningMessage('The bitstream is older than the source files of the project!', 'Program anyway', 'Compile project');

            if (selection === 'Compile project') {
                vscode.commands.executeCommand('vhdl-vxs.compileCurrentProject');
                return;
            }

            if (selection !== 'Program anyway') { return; }
        }

        const probesPath: string | null = vivado.getDebugProbesPath(bitstreamPath);
        const scriptArgs: string[] = [pathUtils.toTclPath(bitstreamPath), probesPath === null ? '-' : pathUtils.toTclPath(probesPath), project.part];

        if (vscode.workspace.getConfiguration('vhdl-vxs').get<string>('programmerMode') === 'gui') {
            // Open hardware manager with selected bitstream
            const command: string = vivado.getVivadoCommand(vivadoPath, vivado.getScriptPath(context, 'program.tcl'), [...scriptArgs, 'gui'], 'gui');
            vivado.startVivadoGui(command, project.projectDir);

            logInfo('Opening programmer for project "' + project.name + '"! Starting vivado can take a moment.');
            return;
        }

        // Program device directly
        const command: string = vivado.getVivadoCommand(vivadoPath, vivado.getScriptPath(context, 'program.tcl'), [...scriptArgs, 'direct']);
        vivado.runInTerminal('Vivado Programmer', project.projectDir, command);

        logInfo('Programming FPGA with project "' + project.name + '" in terminal at ' + getTimestamp() + '!', false);
    });
}
