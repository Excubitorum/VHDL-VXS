import * as path from 'path';
import * as vscode from 'vscode';
import * as pathUtils from './PathUtils';
import * as vivado from './VivadoUtils';
import { getStatusBarVisibility, statusBarVisibility } from './StatusBarVisibility';

// All status bar items grouped by their visibility, used to show/hide them
const projectSelectionItems: vscode.StatusBarItem[] = [];
const projectItems: vscode.StatusBarItem[] = [];
const xsimItems: vscode.StatusBarItem[] = [];

// The project selection is only shown in workspaces containing a vivado project, all other items only if a project is selected
let isVivadoWorkspace: boolean = false;
let hasActiveProject: boolean = false;

let openProgrammerButton: vscode.StatusBarItem | undefined = undefined;

/**
 * @brief Creates a status bar item, all items are aligned left with the same priority like in VHDL-QQS
 */
function createItem(group: vscode.StatusBarItem[]): vscode.StatusBarItem {
    const item: vscode.StatusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 10);
    group.push(item);
    return item;
}

/**
 * @brief Sets if the current workspace contains vivado projects and updates the visibility of all status bar items
 *
 * @param value True if the workspace contains vivado projects
 */
export function setVivadoWorkspace(value: boolean): void {
    isVivadoWorkspace = value;
    updateStatusBarVisibility();
}

/**
 * @brief Sets if a vivado project is selected and updates the visibility of all status bar items
 *
 * @param value True if a vivado project is selected
 */
export function setActiveProject(value: boolean): void {
    hasActiveProject = value;
    updateStatusBarVisibility();
}

/**
 * @brief Shows or hides all items of a group
 */
function setGroupVisibility(items: vscode.StatusBarItem[], visible: boolean): void {
    for (const item of items) {
        if (visible) { item.show(); } else { item.hide(); }
    }
}

/**
 * @brief Shows or hides all status bar items depending on the workspace, the selected project and the XSim feature flag
 */
export function updateStatusBarVisibility(): void {
    const xsimEnabled: boolean = vscode.workspace.getConfiguration('vhdl-vxs').get<boolean>('xsimFeatureFlag') ?? true;
    const visibility: statusBarVisibility = getStatusBarVisibility(isVivadoWorkspace, hasActiveProject, xsimEnabled);

    setGroupVisibility(projectSelectionItems, visibility.projectSelection);
    setGroupVisibility(projectItems, visibility.projectTools);
    setGroupVisibility(xsimItems, visibility.xsim);
}

/**
 * @brief Function initializes the status bar item/button for the active vivado project
 *
 * @param context The context form where the function was ran
 *
 * @returns The initialized status bar item
 */
export function createActiveVivadoProject(context: vscode.ExtensionContext): vscode.StatusBarItem {
    const currentProjectDisplay: vscode.StatusBarItem = createItem(projectSelectionItems);
    currentProjectDisplay.command = 'vhdl-vxs.selectVivadoProject';

    const activeProjectName: string | undefined = context.workspaceState.get('vhdl-vxs.currentActiveVivadoProject', undefined);

    // Check if a project is selected in current workspace
    currentProjectDisplay.text = 'Vivado: ' + (activeProjectName === undefined ? 'None' : vivado.getProjectName(activeProjectName));
    currentProjectDisplay.tooltip = 'Change current active vivado project';

    return currentProjectDisplay;
}

/**
 * @brief Function initializes the status bar item/button for the top level of active project
 *
 * @param context The context form where the function was ran
 *
 * @returns The initialized status bar item
 */
export function createChangeTopLevel(context: vscode.ExtensionContext): vscode.StatusBarItem {
    const currentTopLevelDisplay: vscode.StatusBarItem = createItem(projectItems);

    currentTopLevelDisplay.command = 'vhdl-vxs.changeTopLevel';
    currentTopLevelDisplay.tooltip = 'Change current top level entity of vivado project';

    updateTopLevelDisplay(context, currentTopLevelDisplay);

    return currentTopLevelDisplay;
}

/**
 * @brief Updates the text of the top level status bar item from the active project
 *
 * @param context The context form where the function was ran
 * @param topLevelDisplay The status bar item to update
 */
export function updateTopLevelDisplay(context: vscode.ExtensionContext, topLevelDisplay: vscode.StatusBarItem): void {
    const activeProject: string | null = pathUtils.getCurrentVivadoProject(context, false);
    const currentTopLevel: string | undefined = activeProject === null ? undefined : vivado.getProjectTopLevel(activeProject);

    topLevelDisplay.text = 'Top Level: ' + (currentTopLevel ?? 'None');
}

/**
 * @brief Function initializes the status bar item/button for cleaning output files for active project.
 *
 * @returns The initialized status bar item
 */
export function createCleanProject(): vscode.StatusBarItem {
    const cleanCompileFilesButton: vscode.StatusBarItem = createItem(projectItems);

    cleanCompileFilesButton.command = 'vhdl-vxs.cleanCompileFiles';
    cleanCompileFilesButton.text = '$(trash)';
    cleanCompileFilesButton.tooltip = 'Cleanup files from previous vivado compilation';

    return cleanCompileFilesButton;
}

/**
 * @brief Function initializes the status bar item/button for compiling active project
 *
 * @returns The initialized status bar item
 */
export function createCompileProject(): vscode.StatusBarItem {
    const compileProjectButton: vscode.StatusBarItem = createItem(projectItems);

    compileProjectButton.command = 'vhdl-vxs.compileCurrentProject';
    compileProjectButton.text = '$(play)';
    compileProjectButton.tooltip = 'Compile the currently selected vivado project (synthesis, implementation and bitstream)';

    return compileProjectButton;
}

/**
 * @brief Function initializes the status bar item/button for analysis and elaboration active project
 *
 * @returns The initialized status bar item
 */
export function createAnalysisProject(): vscode.StatusBarItem {
    const analysisProjectButton: vscode.StatusBarItem = createItem(projectItems);

    analysisProjectButton.command = 'vhdl-vxs.analyseElaborateCurrentProject';
    analysisProjectButton.text = '$(check)';
    analysisProjectButton.tooltip = 'Analyse and elaborate the currently selected vivado project';

    return analysisProjectButton;
}

/**
 * @brief Function initializes the status bar item/button for opening the fpga programmer for active project
 *
 * @returns The initialized status bar item
 */
export function createOpenProgrammer(): vscode.StatusBarItem {
    openProgrammerButton = createItem(projectItems);

    openProgrammerButton.command = 'vhdl-vxs.openProgrammerActiveProject';
    openProgrammerButton.text = '$(flame)';
    updateProgrammerTooltip();

    return openProgrammerButton;
}

/**
 * @brief Updates the tooltip of the programmer button depending on the programmer mode
 */
export function updateProgrammerTooltip(): void {
    if (openProgrammerButton === undefined) { return; }

    if (vscode.workspace.getConfiguration('vhdl-vxs').get<string>('programmerMode') === 'gui') {
        openProgrammerButton.tooltip = 'Open vivado hardware manager on active compiled project';
    }
    else {
        openProgrammerButton.tooltip = 'Program the connected FPGA with the active compiled project';
    }
}

/**
 * @brief Function initializes the status bar item/button for opening the rtl viewer for active project
 *
 * @returns The initialized status bar item
 */
export function createOpenRtlViewer(): vscode.StatusBarItem {
    const openRtlViewerButton: vscode.StatusBarItem = createItem(projectItems);

    openRtlViewerButton.command = 'vhdl-vxs.openRtlViewerActiveProject';
    openRtlViewerButton.text = '$(circuit-board)';
    openRtlViewerButton.tooltip = 'Open vivado RTL Viewer (elaborated design schematic) on active project';

    return openRtlViewerButton;
}

/**
 * @brief Function initializes the status bar item/button for the active XSim testbench
 *
 * @param context The context form where the function was ran
 *
 * @returns The initialized status bar item
 */
export function createActiveXsimTestbench(context: vscode.ExtensionContext): vscode.StatusBarItem {
    const currentTestbenchDisplay: vscode.StatusBarItem = createItem(xsimItems);
    currentTestbenchDisplay.command = 'vhdl-vxs.selectXsimTestbench';

    const activeTestbench: string | undefined = context.workspaceState.get('vhdl-vxs.currentActiveXsimTestbench', undefined);

    currentTestbenchDisplay.text = 'XSim: ' + (activeTestbench ?? 'None');
    currentTestbenchDisplay.tooltip = 'Change current active XSim testbench';

    return currentTestbenchDisplay;
}

/**
 * @brief Function initializes the status bar item/button for the active XSim test script
 *
 * @param context The context form where the function was ran
 *
 * @returns The initialized status bar item
 */
export function createActiveXsimTestScript(context: vscode.ExtensionContext): vscode.StatusBarItem {
    const currentTestScriptDisplay: vscode.StatusBarItem = createItem(xsimItems);
    currentTestScriptDisplay.command = 'vhdl-vxs.selectXsimTestScript';

    const activeTestScriptName: string | undefined = context.workspaceState.get('vhdl-vxs.currentActiveXsimTestScript', undefined);

    // Check if a test script is selected in current workspace
    currentTestScriptDisplay.text = 'Test Script: ' + (activeTestScriptName === undefined ? 'None' : path.basename(activeTestScriptName));
    currentTestScriptDisplay.tooltip = 'Change current active XSim test script (None: the simulation runs for the time set in the settings)';

    return currentTestScriptDisplay;
}

/**
 * @brief Function initializes the status bar item/button for running the XSim tests
 *
 * @returns The initialized status bar item
 */
export function createRunTests(): vscode.StatusBarItem {
    const runTestsButton: vscode.StatusBarItem = createItem(xsimItems);

    runTestsButton.command = 'vhdl-vxs.runXsimTest';
    runTestsButton.text = '$(beaker)';
    runTestsButton.tooltip = 'Run XSim tests for active testbench';

    return runTestsButton;
}
