import * as vscode from 'vscode';
import * as path from 'path';

// Import custom libs
import * as vivado from './../lib/VivadoUtils';
import * as xpr from './../lib/XprUtils';
import * as entityUtils from './../lib/EntityUtils';
import * as pathUtils from './../lib/PathUtils';
import { logInfo, logWarning } from './../lib/LogUtils';

/**
 * @brief Command opens the vivado rtl viewer (schematic of the elaborated design) for currently active project. Vivado has no
 * standalone schematic viewer (like qnui of quartus), the schematic is always shown in the vivado GUI, which is started with the
 * project and the elaborated design (the schematic is opened by vivado automatically).
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.openRtlViewerActiveProject', async () => {
        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        // Get vivado install bin path
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath === null) { return; }

        // The elaborated design is the top level of the design sources, a testbench in the design sources is shown instead of the design
        const project: xpr.vivadoProject | null = vivado.readVivadoProject(activeProject, false);
        const topLevelFile: xpr.vivadoProjectFile | undefined = project === null ? undefined : xpr.getTopLevelFile(project);

        if (project !== null && topLevelFile !== undefined && entityUtils.isTestbenchFile(topLevelFile.path)) {
            logWarning('The top level "' + xpr.getTopLevel(project) + '" of the design sources is a testbench, so the RTL Viewer shows the testbench instead of your design! Move the testbench to the simulation sources ("VHDL-VXS: Add File to Simulation Sources") or change the top level.');
        }

        const projectFile: string = pathUtils.getAbsolutePath(activeProject);

        // Start vivado GUI with elaborated design
        const command: string = vivado.getVivadoCommand(vivadoPath, vivado.getScriptPath(context, 'rtl_viewer.tcl'), [pathUtils.toTclPath(projectFile)], 'gui');
        vivado.startVivadoGui(command, path.dirname(projectFile));

        logInfo('Opening RTL Viewer for project "' + vivado.getProjectName(activeProject) + '"! Starting vivado can take a moment.');
    });
}
