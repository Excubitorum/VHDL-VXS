import * as vscode from 'vscode';
import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import * as xpr from '../../lib/XprUtils';
import * as messageUtils from '../../lib/MessageUtils';

/*
 * Integration tests executed in a vs code instance (see runIntegration.ts). All dialogs are replaced by stubs that return
 * prepared answers. The tests modify the vivado test project and check the results in the project file.
 */

type extensionModule = {
    currentVivadoProjectDisplay: vscode.StatusBarItem;
    currentTopLevelDisplay: vscode.StatusBarItem;
    currentXsimTestbenchDisplay: vscode.StatusBarItem;
    currentXsimTestScriptDisplay: vscode.StatusBarItem;
    vivadoMessagesView: { categories: messageUtils.messageGroup[] };
};

const quickPickAnswers: (string | undefined)[] = [];
const inputAnswers: (string | undefined)[] = [];
const openDialogAnswers: (vscode.Uri[] | undefined)[] = [];
const messages: string[] = [];

function log(message: string): void {
    console.log('[VHDL-VXS test] ' + message);
}

/**
 * @brief Replaces all dialogs of vs code with stubs returning the prepared answers
 */
function stubUserInterface(): void {
    const window = vscode.window as unknown as Record<string, unknown>;

    window['showQuickPick'] = async (items: readonly (string | vscode.QuickPickItem)[] | Thenable<readonly (string | vscode.QuickPickItem)[]>, options?: vscode.QuickPickOptions): Promise<unknown> => {
        const resolvedItems = await items;
        const wanted: string | undefined = quickPickAnswers.shift();
        const labels: string[] = resolvedItems.map(item => typeof item === 'string' ? item : item.label);

        log('QuickPick "' + options?.title + '" [' + labels.join(', ') + '] -> ' + wanted);
        if (wanted === undefined) { return undefined; }

        const index: number = labels.indexOf(wanted);
        if (index < 0) { throw new Error('QuickPick "' + options?.title + '" has no item "' + wanted + '"'); }

        return resolvedItems[index];
    };

    window['showInputBox'] = async (options?: vscode.InputBoxOptions): Promise<string | undefined> => {
        const answer: string | undefined = inputAnswers.shift();
        log('InputBox "' + options?.title + '" -> ' + answer);
        return answer;
    };

    window['showOpenDialog'] = async (): Promise<vscode.Uri[] | undefined> => openDialogAnswers.shift();

    for (const name of ['showInformationMessage', 'showWarningMessage', 'showErrorMessage']) {
        window[name] = async (message: string): Promise<undefined> => {
            messages.push(name + ': ' + message);
            log(name + ': ' + message);
            return undefined;
        };
    }
}

/**
 * @brief Waits until a condition is true
 */
async function waitFor(condition: () => boolean, timeout: number, description: string): Promise<void> {
    const end: number = Date.now() + timeout;

    while (!condition()) {
        if (Date.now() > end) { throw new Error('Timeout while waiting for: ' + description); }
        await new Promise(resolve => setTimeout(resolve, 500));
    }
}

/**
 * @brief Gets the module of the activated extension, the module loaded by vs code is searched in the require cache
 * (a new require could load a second instance of the module because of different path cases)
 */
function getExtensionModule(extensionPath: string): extensionModule {
    const mainPath: string = path.join(extensionPath, 'out', 'extension.js').toLowerCase();
    const cacheKeys: string[] = Object.keys(require.cache).filter(key => key.toLowerCase() === mainPath);

    log('Extension module in require cache: ' + cacheKeys.join(', '));

    for (const key of cacheKeys) {
        const exports = require.cache[key]?.exports as extensionModule | undefined;
        if (exports?.currentVivadoProjectDisplay !== undefined) { return exports; }
    }

    throw new Error('Activated extension module not found in require cache!');
}

/**
 * @brief Returns all error messages shown since the given message index
 */
function errorsSince(index: number): string[] {
    return messages.slice(index).filter(message => message.startsWith('showErrorMessage'));
}

export async function run(): Promise<void> {
    const workspaceRoot: string = vscode.workspace.workspaceFolders![0].uri.fsPath;
    const projectFile: string = path.join(workspaceRoot, 'prj', 'vtest.xpr');
    const source = (...parts: string[]): string => path.join(workspaceRoot, ...parts);
    const uri = (filePath: string): vscode.Uri => vscode.Uri.file(filePath);
    const readProject = (): xpr.vivadoProject => xpr.readProject(projectFile);
    const designFiles = (): string[] => xpr.getDesignFileSet(readProject())!.files.map(file => path.relative(workspaceRoot, file.path).replaceAll('\\', '/'));

    const extension: vscode.Extension<unknown> = vscode.extensions.getExtension('excubitor.vhdl-vxs')!;
    let extensionExports: extensionModule | undefined = undefined;

    // Vivado closes a message database with a record of severity 1 when the session ends
    const isDatabaseComplete = (file: string): boolean => fs.existsSync(file) && messageUtils.decodeMessageDatabase(fs.readFileSync(file)).some(message => message.severity === 1);

    // The groups of the messages view after reading the messages again, the view must be visible to be updated
    const readMessageGroups = async (): Promise<Map<string, messageUtils.messageGroup>> => {
        await vscode.commands.executeCommand('vhdl-vxs.refreshMessages');

        const groups: Map<string, messageUtils.messageGroup> = new Map<string, messageUtils.messageGroup>();
        const addGroups = (children: messageUtils.messageGroup[]): void => {
            for (const group of children) {
                groups.set(group.key, group);
                addGroups(group.groups);
            }
        };

        addGroups(extensionExports!.vivadoMessagesView.categories);
        return groups;
    };

    const assertMessageGroups = (groups: Map<string, messageUtils.messageGroup>, keys: string[]): void => {
        for (const key of keys) {
            assert.ok(groups.has(key), 'Message group "' + key + '" missing, groups: ' + [...groups.keys()].join(', '));
        }
    };

    const steps: [string, () => Promise<void>][] = [
        ['activates and registers all commands', async (): Promise<void> => {
            stubUserInterface();
            await extension.activate();
            extensionExports = getExtensionModule(extension.extensionPath);

            const commands: string[] = await vscode.commands.getCommands(true);
            for (const command of extension.packageJSON.contributes.commands as { command: string }[]) {
                assert.ok(commands.includes(command.command), 'Command not registered: ' + command.command);
            }
        }],

        ['selects the vivado project', async (): Promise<void> => {
            quickPickAnswers.push('/prj/vtest.xpr');
            await vscode.commands.executeCommand('vhdl-vxs.selectVivadoProject');

            assert.equal(extensionExports!.currentVivadoProjectDisplay.text, 'Vivado: vtest');
            assert.equal(extensionExports!.currentTopLevelDisplay.text, 'Top Level: top');
        }],

        ['shows the messages view', async (): Promise<void> => {
            await vscode.commands.executeCommand('vivadoMessages.focus');

            // The workspace can contain the outputs of the last test run, all shown messages must be read from existing files
            for (const group of (await readMessageGroups()).values()) {
                for (const file of group.files) { assert.ok(fs.existsSync(file), 'Messages of missing file ' + file); }
            }
        }],

        ['adds files from the explorer context menu (multi selection)', async (): Promise<void> => {
            await vscode.commands.executeCommand('vhdl-vxs.addFileToProjectContext', uri(source('src', 'blinker.vhd')), [uri(source('src', 'blinker.vhd')), uri(source('src', 'legacy.v')), uri(source('constr', 'top.xdc'))]);

            assert.ok(designFiles().includes('src/blinker.vhd'));
            assert.ok(designFiles().includes('src/legacy.v'));
            assert.ok(messages.includes('showWarningMessage: File "top.xdc" is already part of active project (constrs_1)!'));
            assert.ok(messages.includes('showInformationMessage: Added files to active project!'));
        }],

        ['changes the top level and cleans the outputs', async (): Promise<void> => {
            fs.mkdirSync(source('prj', 'vtest.runs'), { recursive: true });

            try {
                quickPickAnswers.push('blinker');
                await vscode.commands.executeCommand('vhdl-vxs.changeTopLevel');

                assert.equal(xpr.getTopLevel(readProject()), 'blinker');
                assert.equal(extensionExports!.currentTopLevelDisplay.text, 'Top Level: blinker');
                await waitFor(() => !fs.existsSync(source('prj', 'vtest.runs')), 10000, 'runs folder is deleted');
            }
            finally {
                quickPickAnswers.length = 0;
                quickPickAnswers.push('top');
                await vscode.commands.executeCommand('vhdl-vxs.changeTopLevel');
            }

            assert.equal(xpr.getTopLevel(readProject()), 'top');
            assert.equal(extensionExports!.currentTopLevelDisplay.text, 'Top Level: top');
        }],

        ['changes the vhdl version', async (): Promise<void> => {
            quickPickAnswers.push('VHDL 2008');
            await vscode.commands.executeCommand('vhdl-vxs.changeVivadoProjectProperty', { name: 'VHDL Version', value: 'VHDL' });
            assert.equal(xpr.getCommonFileType(readProject(), xpr.VHDL_FILE_TYPES), 'VHDL 2008');

            quickPickAnswers.push('VHDL');
            await vscode.commands.executeCommand('vhdl-vxs.changeVivadoProjectProperty', { name: 'VHDL Version', value: 'VHDL 2008' });
            assert.equal(xpr.getCommonFileType(readProject(), xpr.VHDL_FILE_TYPES), 'VHDL');
        }],

        ['removes files with the project explorer button and the explorer context menu', async (): Promise<void> => {
            quickPickAnswers.push('src/blinker.vhd');
            await vscode.commands.executeCommand('vhdl-vxs.removeFileFromProjectExplorer');
            assert.ok(!designFiles().includes('src/blinker.vhd'));

            await vscode.commands.executeCommand('vhdl-vxs.removeFileFromProjectContext', uri(source('src', 'legacy.v')), [uri(source('src', 'legacy.v'))]);
            assert.ok(!designFiles().includes('src/legacy.v'));
        }],

        ['adds and removes the file opened in the editor', async (): Promise<void> => {
            const errorIndex: number = messages.length;
            await vscode.window.showTextDocument(uri(source('src', 'blinker.vhd')));

            await vscode.commands.executeCommand('vhdl-vxs.addFileToProject');
            assert.ok(designFiles().includes('src/blinker.vhd'));

            await vscode.commands.executeCommand('vhdl-vxs.removeFileFromProject');
            assert.ok(!designFiles().includes('src/blinker.vhd'));

            assert.deepEqual(errorsSince(errorIndex), []);
        }],

        ['generates a testbench from the selected entity name', async (): Promise<void> => {
            const editor: vscode.TextEditor = await vscode.window.showTextDocument(uri(source('src', 'blinker.vhd')));
            const start: number = editor.document.getText().indexOf('blinker');
            editor.selection = new vscode.Selection(editor.document.positionAt(start), editor.document.positionAt(start + 'blinker'.length));

            await vscode.commands.executeCommand('vhdl-vxs.generateTestBenchSelection');

            const testbenchPath: string = source('src', 'blinker_tb.vhd');
            assert.ok(fs.existsSync(testbenchPath));

            const testbench: string = fs.readFileSync(testbenchPath, 'utf8');
            assert.ok(testbench.includes('component blinker is'));
            assert.ok(testbench.includes('signal clk : std_logic;'));
            assert.ok(testbench.includes('q => q'));

            fs.rmSync(testbenchPath);
        }],

        ['creates a new entity and adds it to the project', async (): Promise<void> => {
            inputAnswers.push('new_unit');
            openDialogAnswers.push([uri(source('src'))]);
            await vscode.commands.executeCommand('vhdl-vxs.createNewEntity');

            const entityPath: string = source('src', 'new_unit.vhd');
            assert.ok(fs.existsSync(entityPath));
            assert.ok(designFiles().includes('src/new_unit.vhd'));

            await vscode.commands.executeCommand('vhdl-vxs.removeFileFromProjectContext', uri(entityPath), [uri(entityPath)]);
            assert.ok(!designFiles().includes('src/new_unit.vhd'));

            await vscode.commands.executeCommand('workbench.action.closeAllEditors');
            fs.rmSync(entityPath);
        }],

        ['analyses the project and shows the messages of the elaboration', async (): Promise<void> => {
            const messageDb: string = messageUtils.getSessionFiles(projectFile, 'analysis').messageDb;

            await vscode.commands.executeCommand('vhdl-vxs.analyseElaborateCurrentProject');
            await waitFor(() => isDatabaseComplete(messageDb), 180000, 'analysis finished');

            const groups: Map<string, messageUtils.messageGroup> = await readMessageGroups();
            assertMessageGroups(groups, ['Elaborated Design/General Messages']);

            const messages: messageUtils.vivadoMessage[] = groups.get('Elaborated Design/General Messages')!.messages;
            assert.ok(messages.some(message => message.id === 'Synth 8-638'), 'Message "synthesizing module" missing');
            assert.deepEqual(messages.filter(message => message.severity === 'error'), []);
        }],

        ['selects the XSim testbench and test script', async (): Promise<void> => {
            quickPickAnswers.push('tb_top');
            await vscode.commands.executeCommand('vhdl-vxs.selectXsimTestbench');
            assert.equal(extensionExports!.currentXsimTestbenchDisplay.text, 'XSim: tb_top');

            quickPickAnswers.push('None');
            await vscode.commands.executeCommand('vhdl-vxs.selectXsimTestScript');
            assert.equal(extensionExports!.currentXsimTestScriptDisplay.text, 'Test Script: None');
        }],

        ['runs the XSim tests in the terminal', async (): Promise<void> => {
            const simulationLog: string = source('prj', 'vtest.sim', 'sim_1', 'behav', 'xsim', 'simulate.log');
            const startTime: number = Date.now();

            await vscode.commands.executeCommand('vhdl-vxs.runXsimTest');

            assert.ok(vscode.window.terminals.some(terminal => terminal.name === 'XSim Tests'));
            await waitFor(() => fs.existsSync(simulationLog) && fs.statSync(simulationLog).mtimeMs > startTime && fs.readFileSync(simulationLog, 'utf8').includes('Simulation finished'), 120000, 'simulation finished');

            // The second run doesn't need vivado anymore
            await new Promise(resolve => setTimeout(resolve, 3000));
            const secondStart: number = Date.now();
            await vscode.commands.executeCommand('vhdl-vxs.runXsimTest');
            assert.ok(Date.now() - secondStart < 3000, 'Second run started vivado');
            await waitFor(() => fs.statSync(simulationLog).mtimeMs > secondStart && fs.readFileSync(simulationLog, 'utf8').includes('Exiting xsim'), 120000, 'second simulation finished');

            // Wait until the runner script has finished, else the simulation folder is still in use
            await new Promise(resolve => setTimeout(resolve, 5000));

            assertMessageGroups(await readMessageGroups(), ['Simulation/Compile', 'Simulation/Elaborate', 'Simulation/Simulate']);
        }],

        ['cleans the project output folder', async (): Promise<void> => {
            fs.writeFileSync(source('prj', 'vivado_1234.backup.log'), '');
            const errorIndex: number = messages.length;

            await vscode.commands.executeCommand('vhdl-vxs.cleanCompileFiles');

            assert.ok(!fs.existsSync(source('prj', 'vtest.sim')));
            assert.ok(!fs.existsSync(source('prj', 'vivado_1234.backup.log')));
            assert.ok(fs.existsSync(projectFile));
            assert.deepEqual(errorsSince(errorIndex), []);

            // The messages of the elaboration (in the cache folder) and of the simulation were deleted
            assert.equal((await readMessageGroups()).size, 0);
        }],

        ['compiles the project in the terminal', async (): Promise<void> => {
            if (process.env.VXS_TEST_COMPILE !== '1') {
                log('Skipped (set VXS_TEST_COMPILE=1)');
                return;
            }

            assert.equal(xpr.getTopLevel(readProject()), 'top');

            await vscode.commands.executeCommand('vhdl-vxs.compileCurrentProject');
            await waitFor(() => fs.existsSync(source('prj', 'vtest.runs', 'impl_1', 'top.bit')) || fs.existsSync(source('prj', 'vtest.runs', 'impl_1', '.vivado.error.rst')) || fs.existsSync(source('prj', 'vtest.runs', 'synth_1', '.vivado.error.rst')), 600000, 'compilation finished');
            assert.ok(fs.existsSync(source('prj', 'vtest.runs', 'impl_1', 'top.bit')), 'Compilation failed');

            await waitFor(() => isDatabaseComplete(messageUtils.getSessionFiles(projectFile, 'compile').messageDb), 60000, 'compile session finished');
            assertMessageGroups(await readMessageGroups(), ['Vivado Commands/General Messages', 'Synthesis/synth_1', 'Implementation/Design Initialization', 'Implementation/Route Design', 'Implementation/Write Bitstream']);
        }],

        ['collects debug information', async (): Promise<void> => {
            await vscode.commands.executeCommand('vhdl-vxs.genDebugDevInfo');
        }]
    ];

    const failures: string[] = [];

    for (const [name, step] of steps) {
        log('STEP: ' + name);

        try {
            await step();
            log('PASSED: ' + name);
        }
        catch (err) {
            log('FAILED: ' + name + ': ' + String(err));
            failures.push(name + ': ' + String(err));
        }
    }

    log('Messages shown during test:\n  ' + messages.join('\n  '));

    if (failures.length > 0) {
        throw new Error(failures.length + ' integration test steps failed:\n' + failures.join('\n'));
    }
}
