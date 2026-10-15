import * as vscode from 'vscode';

// Import custom libs
import * as vivado from './../lib/VivadoUtils';
import * as xpr from './../lib/XprUtils';
import * as pathUtils from './../lib/PathUtils';
import { logError } from './../lib/LogUtils';

import { refreshProjectData } from '../extension';

interface BoardQuickPickItem extends vscode.QuickPickItem {
    boardPart: string;
    part: string;
}

/**
 * @brief Lets the user select a family and a part of this family
 *
 * @returns The selected part or undefined if the selection was canceled
 */
async function selectPart(catalog: vivado.deviceCatalog, currentPart: string): Promise<string | undefined> {
    const families: string[] = Object.keys(catalog.families).sort();

    if (families.length === 0) {
        logError('No devices are installed in vivado!');
        return undefined;
    }

    const selectedFamily: string | undefined = await vscode.window.showQuickPick(families, { title: 'Select a chip family' });
    if (selectedFamily === undefined) { return undefined; }

    const parts: vscode.QuickPickItem[] = catalog.families[selectedFamily].map(part => ({ label: part, description: part === currentPart ? '(current)' : undefined }));

    const selectedPart: vscode.QuickPickItem | undefined = await vscode.window.showQuickPick(parts, { title: 'Select a chip', matchOnDescription: true });
    return selectedPart?.label;
}

/**
 * @brief Command is called once user clicks on a project property
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.changeVivadoProjectProperty', async (element: vivado.vivadoProperty) => {
        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        // Get vivado install bin path
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath === null) { return; }

        const project: xpr.vivadoProject | null = vivado.readVivadoProject(activeProject);
        if (project === null) { return; }

        let success: boolean = false;

        switch (element.name) {
            case 'Device':
            case 'Family': {
                const catalog: vivado.deviceCatalog | null = await vivado.getDeviceCatalog(context, vivadoPath);
                if (catalog === null) { return; }

                const selectedPart: string | undefined = await selectPart(catalog, project.part);
                if (selectedPart === undefined) { return; }

                // Changing the part removes the board of the project
                if (project.boardPart !== '' && selectedPart !== project.part) {
                    const selection: string | undefined = await vscode.window.showWarningMessage('Changing the part removes the board "' + project.boardPart + '" from the project!', 'Change part');
                    if (selection !== 'Change part') { return; }
                }

                success = await vivado.runProjectCommand(context, activeProject, vivadoPath, 'Changing part to "' + selectedPart + '"', ['set_part', selectedPart]);
                break;
            }

            case 'Board': {
                const catalog: vivado.deviceCatalog | null = await vivado.getDeviceCatalog(context, vivadoPath);
                if (catalog === null) { return; }

                const boards: BoardQuickPickItem[] = catalog.boards.map(board => ({
                    label: board.name,
                    description: board.part,
                    detail: board.boardPart + (board.boardPart === project.boardPart ? ' (current)' : ''),
                    boardPart: board.boardPart,
                    part: board.part
                }));

                if (boards.length === 0) {
                    logError('No boards are installed in vivado! Boards can be installed in the vivado board store.');
                    return;
                }

                boards.sort((a, b) => a.label.localeCompare(b.label));
                boards.unshift({ label: 'None', description: 'Use only the part without a board', boardPart: '-', part: '' });

                const selectedBoard: BoardQuickPickItem | undefined = await vscode.window.showQuickPick(boards, { title: 'Select a board', matchOnDescription: true, matchOnDetail: true });
                if (selectedBoard === undefined) { return; }

                success = await vivado.runProjectCommand(context, activeProject, vivadoPath, 'Changing board to "' + selectedBoard.label + '"', ['set_board_part', selectedBoard.boardPart]);
                break;
            }

            case 'VHDL Version': {
                // Ask user to select a vhdl version
                const selectedVhdlVersion: vscode.QuickPickItem | undefined = await vscode.window.showQuickPick(vivado.getAvailableVhdlVersions(), { title: 'Select a VHDL version (applied to all VHDL files of the project)' });
                if (selectedVhdlVersion === undefined) { return; }

                success = await vivado.runProjectCommand(context, activeProject, vivadoPath, 'Changing VHDL version to "' + selectedVhdlVersion.label + '"', ['set_file_type', 'vhdl', selectedVhdlVersion.label]);
                break;
            }

            case 'Verilog Version': {
                // Ask user to select a verilog version
                const selectedVerilogVersion: vscode.QuickPickItem | undefined = await vscode.window.showQuickPick(vivado.getAvailableVerilogVersions(), { title: 'Select a Verilog version (applied to all Verilog files of the project)' });
                if (selectedVerilogVersion === undefined) { return; }

                success = await vivado.runProjectCommand(context, activeProject, vivadoPath, 'Changing Verilog version to "' + selectedVerilogVersion.label + '"', ['set_file_type', 'verilog', selectedVerilogVersion.label]);
                break;
            }

            default:
                break;
        }

        if (success) {
            refreshProjectData(context);
        }
    });
}
