import * as vscode from 'vscode';
import * as path from 'path';

// Import custom libs
import * as testbenchCommands from './../lib/TestbenchCommand';
import * as tomlUtils from './../lib/TomlUtils';
import * as pathUtils from './../lib/PathUtils';
import * as entityUtils from './../lib/EntityUtils';
import { logError } from './../lib/LogUtils';

import { outputChannel } from '../extension';

/**
 * @brief Command generates a new testbench for a entity. This commands uses the toml file to get available entities and present the user with a menu selection.
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.generateTestBenchExplorer', async () => {
        // Get toml file path set in vs code setting
        const pathToToml = pathUtils.getTomlLocalPath();
        if (pathToToml === null) { return; }

        // Get all entities listed in toml file
        const allEntities = tomlUtils.getAllEntities(pathUtils.getWorkspacePath()!, pathToToml);
        if (allEntities === null) { return; }

        // Only VHDL files can be used to generate testbenches
        const vhdlFiles: string[] = allEntities.filter(file => entityUtils.VHDL_FILE_EXTENSIONS.includes(path.extname(file).toLowerCase()));

        // Remove file extensions
        const allEntityNames: string[] = vhdlFiles.map(file => path.basename(file, path.extname(file)));

        // Ask user to pick a entity
        const selectedEntity: string | undefined = await vscode.window.showQuickPick([...new Set(allEntityNames)].sort(), { title: 'Select a entity to create a testbench' });
        if (selectedEntity === undefined) { return; }

        // Check if a testbench was selected to create a testbench
        if (selectedEntity.endsWith('_tb') || selectedEntity.startsWith('tb_')) {
            logError('Can\'t create a testbench of a testbench!');
            return;
        }

        // Check if testbench for selected entity already exists
        if (allEntityNames.includes(selectedEntity + '_tb')) {
            logError('The testbench for this entity already exists!');
            return;
        }

        // Check if selected entity has a entity file
        const pathToEntityFile: string | undefined = vhdlFiles[allEntityNames.indexOf(selectedEntity)];

        // Trow error if no file was found
        if (pathToEntityFile === undefined) {
            logError('Selected expression is not defined as a entity in your project!');
            return;
        }

        console.log('Found file associated with selected entity at "' + pathToEntityFile + '"');
        outputChannel.appendLine('Found file associated with selected entity at "' + pathToEntityFile + '"');

        const testbenchPath: string | null = testbenchCommands.createNewTestbench(context, selectedEntity, pathToEntityFile);
        if (testbenchPath === null) { return; }

        await testbenchCommands.showCreatedTestbench(context, testbenchPath);
    });
}
