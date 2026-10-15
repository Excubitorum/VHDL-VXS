/*
 * Decides which status bar items are shown. This file must not import vscode, so it can be tested
 * without a running instance of vs code.
 */

export type statusBarVisibility = {
    /** Button to select the vivado project */
    projectSelection: boolean;
    /** Top level, clean, compile, analysis, programmer and RTL viewer buttons */
    projectTools: boolean;
    /** XSim testbench, test script and run tests buttons */
    xsim: boolean;
}

/**
 * @brief Gets the visibility of the status bar items. To keep the status bar clean, only the project selection is shown
 * in workspaces containing vivado projects, all other buttons are shown after a project was selected.
 *
 * @param isVivadoWorkspace True if the workspace contains vivado projects
 * @param hasActiveProject True if a vivado project is selected
 * @param xsimEnabled True if the XSim integration is enabled
 *
 * @returns The visibility of the status bar items
 */
export function getStatusBarVisibility(isVivadoWorkspace: boolean, hasActiveProject: boolean, xsimEnabled: boolean): statusBarVisibility {
    return {
        projectSelection: isVivadoWorkspace || hasActiveProject,
        projectTools: hasActiveProject,
        xsim: hasActiveProject && xsimEnabled
    };
}
