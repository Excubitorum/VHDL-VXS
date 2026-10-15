import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

// Import custom libs
import * as vivado from './../lib/VivadoUtils';
import * as xpr from './../lib/XprUtils';
import * as entityUtils from './../lib/EntityUtils';
import * as pathUtils from './../lib/PathUtils';
import { logError, logInfo } from './../lib/LogUtils';

import { outputChannel, refreshProjectData } from '../extension';

const VHDL_IDENTIFIER_FORMAT: RegExp = /^[a-zA-Z][a-zA-Z0-9_]*$/;

/**
 * @brief Command used to create a new entity from a template file
 * @author BakxY
 */
export function getCommand(context: vscode.ExtensionContext): vscode.Disposable {
    return vscode.commands.registerCommand('vhdl-vxs.createNewEntity', async () => {
        // Get currently active project
        const activeProject: string | null = pathUtils.getCurrentVivadoProject(context);
        if (activeProject === null) { return; }

        // Get vivado install bin path
        const vivadoPath: string | null = pathUtils.getVivadoBinPath();
        if (vivadoPath === null) { return; }

        const entityName: string | undefined = await vscode.window.showInputBox({
            title: 'Enter the identifier for the new entity',
            validateInput: (value: string) => VHDL_IDENTIFIER_FORMAT.test(value) ? '' : 'Not a valid VHDL identifier!'
        });
        if (entityName === undefined) { return; }

        if (entityName.endsWith('_tb')) {
            logError('Entity name can\'t end in "_tb"! Suffix "_tb" is reserved for testbenches!');
            return;
        }

        const project: xpr.vivadoProject | null = vivado.readVivadoProject(activeProject);
        if (project === null) { return; }

        // Check if there already exits a entity with user specified name in the project
        for (const fileSet of project.fileSets) {
            for (const file of fileSet.files) {
                const existingNames: string[] = [path.basename(file.path, path.extname(file.path)), ...entityUtils.extractDesignUnitNames(file.path)];

                if (existingNames.some(name => name.toLowerCase() === entityName.toLowerCase())) {
                    logError('There already exists a entity with the name "' + entityName + '" in current project!');
                    return;
                }
            }
        }

        // Ask user where to save the new entity to
        const activeEditor: vscode.TextEditor | undefined = vscode.window.activeTextEditor;
        const defaultFolder: string = activeEditor !== undefined && activeEditor.document.uri.scheme === 'file' ? path.dirname(activeEditor.document.fileName) : pathUtils.getWorkspacePath() ?? '';

        const targetFolder: vscode.Uri[] | undefined = await vscode.window.showOpenDialog({
            canSelectFolders: true,
            canSelectFiles: false,
            canSelectMany: false,
            defaultUri: vscode.Uri.file(defaultFolder),
            openLabel: 'Select Folder',
            title: 'Select folder to store the new entity in'
        });
        if (targetFolder === undefined) { return; }

        const targetFilePath = path.join(targetFolder[0].fsPath, entityName + '.vhd');

        // Check if file already exists
        if (fs.existsSync(targetFilePath)) {
            logError('Target file already exists at "' + targetFilePath + '"');
            return;
        }

        // Generate entire path for template file
        const PATH_TO_ENTITY_TEMPLATE: string = path.join(context.extensionPath, 'res', 'entity_template.vhd');
        console.log('Loading template file from "' + PATH_TO_ENTITY_TEMPLATE + '"');
        outputChannel.appendLine('Loading template file from "' + PATH_TO_ENTITY_TEMPLATE + '"');

        let generatedEntity: string = fs.readFileSync(PATH_TO_ENTITY_TEMPLATE, 'utf-8');

        // Populate template
        generatedEntity = generatedEntity.replaceAll('ENTITY_NAME', entityName);
        generatedEntity = generatedEntity.replaceAll('DATE_CREATED', new Date().toLocaleDateString('de-CH'));

        // Write template to fs
        console.log('Writing template to "' + targetFilePath + '"');
        outputChannel.appendLine('Writing template to "' + targetFilePath + '"');
        fs.writeFileSync(targetFilePath, generatedEntity);

        await vscode.window.showTextDocument(vscode.Uri.file(targetFilePath));

        // Add file to project as source file
        if (!await vivado.addFilesToProject(context, activeProject, vivadoPath, [targetFilePath])) { return; }

        refreshProjectData(context);
        logInfo('Finished creation of entity and added to active project as source file!');
    });
}
