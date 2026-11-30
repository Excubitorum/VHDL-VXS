import * as vscode from 'vscode';

// Import custom libs
import * as vivado from './lib/VivadoUtils';
import * as statusBarCreator from './lib/StatusBarUtils';
import * as stutterModeUtils from './lib/StutterModeUtils';
import * as pathUtils from './lib/PathUtils';
import * as xpr from './lib/XprUtils';
import * as messagesView from './lib/MessagesView';
import * as updateUtils from './lib/UpdateUtils';

// Import command creators
import * as manualActivateExtension from './commands/manualActivateExtension';
import * as generateTestBenchSelection from './commands/generateTestBenchSelection';
import * as generateTestBenchExplorer from './commands/generateTestBenchExplorer';
import * as selectVivadoProject from './commands/selectVivadoProject';
import * as compileCurrentProject from './commands/compileCurrentProject';
import * as analyseElaborateCurrentProject from './commands/analyseElaborateCurrentProject';
import * as cleanCompileFiles from './commands/cleanCompileFiles';
import * as openProgrammerActiveProject from './commands/openProgrammerActiveProject';
import * as openRtlViewerActiveProject from './commands/openRtlViewerActiveProject';
import * as openProjectInVivado from './commands/openProjectInVivado';
import * as changeTopLevel from './commands/changeTopLevel';
import * as addFileToProjectContext from './commands/addFileToProjectContext';
import * as addFileToProject from './commands/addFileToProject';
import * as addFileToSimulationSources from './commands/addFileToSimulationSources';
import * as removeFileFromProjectContext from './commands/removeFileFromProjectContext';
import * as removeFileFromProject from './commands/removeFileFromProject';
import * as removeFileFromProjectExplorer from './commands/removeFileFromProjectExplorer';
import * as refreshSourceFiles from './commands/refreshSourceFiles';
import * as createNewEntity from './commands/createNewEntity';
import * as copyEntityToComponent from './commands/copyEntityToComponent';
import * as selectXsimTestbench from './commands/selectXsimTestbench';
import * as selectXsimTestScript from './commands/selectXsimTestScript';
import * as runXsimTest from './commands/runXsimTest';
import * as changeVivadoProjectProperty from './commands/changeVivadoProjectProperty';
import * as createGitignore from './commands/createGitignore';
import * as genDebugDevInfo from './commands/genDebugDevInfo';
import * as refreshMessages from './commands/refreshMessages';
import * as copyMessage from './commands/copyMessage';
import * as openMessageLog from './commands/openMessageLog';
import * as checkForUpdate from './commands/checkForUpdate';

// Import code formatters
import * as vhdl from './formatter/vhdl';

// Exports to all lib files and external command files
export let outputChannel: vscode.OutputChannel;
export let vivadoProjectFilesView: vivado.VivadoProjectFileTreeDataProvider;
export let vivadoProjectPropertiesView: vivado.VivadoProjectPropertiesTreeDataProvider;
export let vivadoMessagesView: messagesView.VivadoMessagesViewProvider;
export let currentXsimTestbenchDisplay: vscode.StatusBarItem;
export let runXsimTestsButton: vscode.StatusBarItem;
export let currentVivadoProjectDisplay: vscode.StatusBarItem;
export let currentXsimTestScriptDisplay: vscode.StatusBarItem;
export let currentTopLevelDisplay: vscode.StatusBarItem;

// The installed devices are read once per session in background, if they aren't cached yet
let deviceCatalogRequested: boolean = false;

/**
 * @brief Updates all views and status bar items showing data of the active project
 *
 * @param context The context form where the function was ran
 */
export function refreshProjectData(context: vscode.ExtensionContext): void {
    const activeProject: string | null = pathUtils.getCurrentVivadoProject(context, false);

    vivadoProjectFilesView.updateData(context, activeProject);
    vivadoProjectPropertiesView.updateData(context, activeProject);
    vivadoMessagesView.updateProject(activeProject);
    statusBarCreator.updateTopLevelDisplay(context, currentTopLevelDisplay);

    // All buttons except the project selection are only shown if a project is selected
    statusBarCreator.setActiveProject(activeProject !== null);

    if (activeProject === null || deviceCatalogRequested) { return; }

    // Read the installed devices, so the family of the part can be displayed
    const vivadoPath: string | null = pathUtils.getVivadoBinPath(false);
    if (vivadoPath === null || vivado.getCachedDeviceCatalog(context, vivadoPath) !== null) { return; }

    deviceCatalogRequested = true;
    vivado.getDeviceCatalog(context, vivadoPath, true).then(() => {
        vivadoProjectPropertiesView.updateData(context, pathUtils.getCurrentVivadoProject(context, false));
    });
}

/**
 * @brief Checks if the workspace contains vivado projects, the status bar items are only shown in these workspaces
 *
 * @param context The context form where the function was ran
 */
async function updateVivadoWorkspace(context: vscode.ExtensionContext): Promise<void> {
    const projectFiles: vscode.Uri[] = await vscode.workspace.findFiles('**/*.xpr', vivado.GENERATED_FOLDERS_EXCLUDE, 1);
    statusBarCreator.setVivadoWorkspace(projectFiles.length > 0 || pathUtils.getCurrentVivadoProject(context, false) !== null);
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
    // Create a new output channel for this extension
    outputChannel = vscode.window.createOutputChannel("VHDL-VXS");

    // The old installation (publisher "local") registers the same commands, it is uninstalled first
    if (updateUtils.removeLegacyExtension(context)) { return; }

    // Push all commands to extension subscriptions
    context.subscriptions.push(manualActivateExtension.getCommand());
    context.subscriptions.push(generateTestBenchSelection.getCommand(context));
    context.subscriptions.push(generateTestBenchExplorer.getCommand(context));
    context.subscriptions.push(selectVivadoProject.getCommand(context));
    context.subscriptions.push(compileCurrentProject.getCommand(context));
    context.subscriptions.push(analyseElaborateCurrentProject.getCommand(context));
    context.subscriptions.push(cleanCompileFiles.getCommand(context));
    context.subscriptions.push(openProgrammerActiveProject.getCommand(context));
    context.subscriptions.push(openRtlViewerActiveProject.getCommand(context));
    context.subscriptions.push(openProjectInVivado.getCommand(context));
    context.subscriptions.push(changeTopLevel.getCommand(context));
    context.subscriptions.push(addFileToProjectContext.getCommand(context));
    context.subscriptions.push(addFileToProject.getCommand(context));
    context.subscriptions.push(addFileToSimulationSources.getCommand(context));
    context.subscriptions.push(removeFileFromProjectContext.getCommand(context));
    context.subscriptions.push(removeFileFromProject.getCommand(context));
    context.subscriptions.push(removeFileFromProjectExplorer.getCommand(context));
    context.subscriptions.push(refreshSourceFiles.getCommand(context));
    context.subscriptions.push(createNewEntity.getCommand(context));
    context.subscriptions.push(copyEntityToComponent.getCommand());
    context.subscriptions.push(selectXsimTestbench.getCommand(context));
    context.subscriptions.push(selectXsimTestScript.getCommand(context));
    context.subscriptions.push(runXsimTest.getCommand(context));
    context.subscriptions.push(changeVivadoProjectProperty.getCommand(context));
    context.subscriptions.push(createGitignore.getCommand(context));
    context.subscriptions.push(genDebugDevInfo.getCommand(context));
    context.subscriptions.push(refreshMessages.getCommand());
    context.subscriptions.push(copyMessage.getCommand());
    context.subscriptions.push(openMessageLog.getCommand());
    context.subscriptions.push(checkForUpdate.getCommand(context));

    // Create status bar item to display the active vivado project
    currentVivadoProjectDisplay = statusBarCreator.createActiveVivadoProject(context);
    context.subscriptions.push(currentVivadoProjectDisplay);

    // Create status bar item to display the current top level entity
    currentTopLevelDisplay = statusBarCreator.createChangeTopLevel(context);
    context.subscriptions.push(currentTopLevelDisplay);

    // Create all remaining status bar items
    context.subscriptions.push(statusBarCreator.createCleanProject());
    context.subscriptions.push(statusBarCreator.createCompileProject());
    context.subscriptions.push(statusBarCreator.createAnalysisProject());
    context.subscriptions.push(statusBarCreator.createOpenProgrammer());
    context.subscriptions.push(statusBarCreator.createOpenRtlViewer());

    // Create status bar item to display the active XSim testbench and test script
    currentXsimTestbenchDisplay = statusBarCreator.createActiveXsimTestbench(context);
    context.subscriptions.push(currentXsimTestbenchDisplay);
    currentXsimTestScriptDisplay = statusBarCreator.createActiveXsimTestScript(context);
    context.subscriptions.push(currentXsimTestScriptDisplay);

    // Create status bar item to run XSim tests
    runXsimTestsButton = statusBarCreator.createRunTests();
    context.subscriptions.push(runXsimTestsButton);

    // Attach function as event handler to config changes
    context.subscriptions.push(vscode.workspace.onDidChangeConfiguration(async event => {
        if (event.affectsConfiguration('vhdl-vxs.xsimFeatureFlag')) {
            statusBarCreator.updateStatusBarVisibility();
            vivadoMessagesView.refresh();
        }

        if (event.affectsConfiguration('vhdl-vxs.programmerMode')) {
            statusBarCreator.updateProgrammerTooltip();
        }

        if (event.affectsConfiguration('vhdl-vxs.vivadoBinPath')) {
            const vivadoPath: string | null = pathUtils.getVivadoBinPath();

            if (vivadoPath !== null) {
                vivado.checkVivadoVersion(vivadoPath);
                refreshProjectData(context);
            }
        }
    }));

    // Create and add vivado project files view to custom activity bar item
    vivadoProjectFilesView = new vivado.VivadoProjectFileTreeDataProvider();
    context.subscriptions.push(vscode.window.createTreeView('vivadoProjectSourceFiles', { treeDataProvider: vivadoProjectFilesView }));

    // Create and add vivado properties view to custom activity bar item
    vivadoProjectPropertiesView = new vivado.VivadoProjectPropertiesTreeDataProvider();
    context.subscriptions.push(vscode.window.createTreeView('vivadoProjectProperties', { treeDataProvider: vivadoProjectPropertiesView }));

    // Create and add vivado messages view to custom activity bar item
    vivadoMessagesView = new messagesView.VivadoMessagesViewProvider(context);
    context.subscriptions.push(vivadoMessagesView);
    context.subscriptions.push(vscode.window.registerWebviewViewProvider(messagesView.VivadoMessagesViewProvider.viewType, vivadoMessagesView));

    // Update views if the project file is changed (e.g. by vivado)
    let refreshTimer: NodeJS.Timeout | undefined = undefined;
    const projectWatcher: vscode.FileSystemWatcher = vscode.workspace.createFileSystemWatcher('**/*.xpr');

    projectWatcher.onDidChange(uri => {
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context, false);
        if (activeProject === null || !xpr.isSamePath(uri.fsPath, pathUtils.getAbsolutePath(activeProject))) { return; }

        if (refreshTimer !== undefined) { clearTimeout(refreshTimer); }
        refreshTimer = setTimeout(() => refreshProjectData(context), 500);
    });
    projectWatcher.onDidCreate(() => updateVivadoWorkspace(context));
    projectWatcher.onDidDelete(() => {
        updateVivadoWorkspace(context);
        refreshProjectData(context);
    });
    context.subscriptions.push(projectWatcher);

    // Show status bar items only in workspaces with vivado projects
    await updateVivadoWorkspace(context);

    // Update custom views with current data
    refreshProjectData(context);

    // Check the version of the vivado installation if a project is selected
    if (pathUtils.getCurrentVivadoProject(context, false) !== null) {
        const vivadoPath: string | null = pathUtils.getVivadoBinPath(false);
        if (vivadoPath !== null) { vivado.checkVivadoVersion(vivadoPath); }
    }

    // Create new document formatter for vhdl files (VHDL_lang is downloaded the first time a file is formatted)
    context.subscriptions.push(vhdl.getFormatter(context));

    // Setup stutter mode, if feature flag is enabled
    if (vscode.workspace.getConfiguration('vhdl-vxs').get('stutterModeFeatureFlag')) {
        context.subscriptions.push(stutterModeUtils.setupStutterMode());
    }

    // Install new releases of the extension (setting vhdl-vxs.autoUpdate)
    updateUtils.setupAutoUpdate(context);
}

export function deactivate(): void {

}
