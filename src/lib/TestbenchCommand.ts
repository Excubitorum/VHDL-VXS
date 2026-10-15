import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as entityUtils from './EntityUtils';
import * as testbenchUtils from './TestbenchUtils';
import * as pathUtils from './PathUtils';
import * as vivado from './VivadoUtils';
import { outputChannel } from '../extension';
import { logError } from './LogUtils';

/**
 * @brief Runs all support function that are needed to create a new testbench for a provided entity and writes that testbench to the file system
 *
 * @param context Context from where the command was ran
 * @param entityName Name of the entity that the testbench should be generated for
 * @param pathToEntityFile Path to the file containing the entity
 *
 * @returns The path to the created testbench or null if no testbench was created
 */
export function createNewTestbench(context: vscode.ExtensionContext, entityName: string, pathToEntityFile: string): string | null {
    // Get content of entity definition
    const entityContent: string | undefined = entityUtils.getEntityContents(pathToEntityFile)?.replaceAll('\r', '');
    if (entityContent === undefined) { return null; }

    // Separate generic definitions for the rest
    const genericContent: string | null = entityUtils.getGenericContent(entityContent);

    // Separate port definitions for the rest
    const portContent: string | null = entityUtils.getPortContent(entityContent);
    if (portContent === null) { return null; }

    const portProperties: entityUtils.entityProperty[] | null = entityUtils.getPortPropertiesFromContent(portContent);
    if (portProperties === null) { return null; }

    const genericProperties: entityUtils.entityProperty[] | null = entityUtils.getGenericPropertiesFromContent(genericContent);

    // Generate entire path for template file
    const PATH_TO_TESTBENCH_TEMPLATE: string = path.join(context.extensionPath, 'res', 'testbench_template.vhd');
    console.log('Loading template file from "' + PATH_TO_TESTBENCH_TEMPLATE + '"');
    outputChannel.appendLine('Loading template file from "' + PATH_TO_TESTBENCH_TEMPLATE + '"');

    let generatedTestbench: string = fs.readFileSync(PATH_TO_TESTBENCH_TEMPLATE, 'utf-8');

    // Fill in template file
    generatedTestbench = generatedTestbench.replaceAll('TESTBENCH_ENTITY', entityName);
    generatedTestbench = generatedTestbench.replaceAll('DATE_CREATED', new Date().toLocaleDateString('de-CH'));

    const componentContent = testbenchUtils.generateTestbenchComponent(genericProperties, portProperties);
    generatedTestbench = generatedTestbench.replaceAll('ENTITY_CONTENT', componentContent);

    const testbenchSignals = testbenchUtils.generateTestbenchSignals(portProperties);
    generatedTestbench = generatedTestbench.replaceAll('TESTBENCH_INTERNAL_SIGNALS', testbenchSignals);

    const testbenchSignalMapping = testbenchUtils.generateSignalMapping(portProperties);
    generatedTestbench = generatedTestbench.replaceAll('ENTITY_INTERAL_MAPPING', testbenchSignalMapping);

    const extension: string = path.extname(pathToEntityFile);
    const testbenchPath: string = path.join(path.dirname(pathToEntityFile), path.basename(pathToEntityFile, extension) + '_tb' + extension);

    // Check if new template file exists already
    if (fs.existsSync(testbenchPath)) {
        logError('File "' + testbenchPath + '" already exits!');
        return null;
    }

    // Write template to fs
    console.log('Writing testbench to "' + testbenchPath + '"');
    outputChannel.appendLine('Writing testbench to "' + testbenchPath + '"');
    fs.writeFileSync(testbenchPath, generatedTestbench);

    return testbenchPath;
}

/**
 * @brief Informs the user about a created testbench and offers to open it and to add it to the simulation sources of the active project
 *
 * @param context Context from where the command was ran
 * @param testbenchPath Path to the created testbench
 */
export async function showCreatedTestbench(context: vscode.ExtensionContext, testbenchPath: string): Promise<void> {
    const activeProject: string | null = pathUtils.getCurrentVivadoProject(context, false);

    const actions: string[] = ['Open'];
    if (activeProject !== null) { actions.push('Add to Vivado project'); }

    const selectedAction: string | undefined = await vscode.window.showInformationMessage('Created testbench "' + path.basename(testbenchPath) + '"!', ...actions);

    if (selectedAction === 'Open') {
        await vscode.window.showTextDocument(vscode.Uri.file(testbenchPath));
    }

    if (selectedAction === 'Add to Vivado project' && activeProject !== null) {
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath === null) { return; }

        await vivado.addFilesToProject(context, activeProject, vivadoPath, [testbenchPath]);
    }
}
