import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as xpr from '../lib/XprUtils';
import * as messageUtils from '../lib/MessageUtils';

// The message files of the fixture were written by vivado 2026.1 (paths replaced), the project file only contains the runs
const FIXTURES: string = path.join(__dirname, '..', '..', 'test-fixtures', 'messages');
const PROJECT_FILE: string = path.join(FIXTURES, 'prj', 'msg.xpr');
const RUNS: string = path.join(FIXTURES, 'prj', 'msg.runs');
const SIMULATION: string = path.join(FIXTURES, 'prj', 'msg.sim', 'sim_1', 'behav', 'xsim');

const LOG_PREFIXES: { [severity: string]: string } = { error: 'ERROR', criticalWarning: 'CRITICAL WARNING', warning: 'WARNING', info: 'INFO' };

function getText(message: messageUtils.vivadoMessage): string {
    return message.parts.map(part => typeof part === 'string' ? part : part.text).join('');
}

/**
 * @brief Gets the first line of a message as written in the log of vivado
 */
function getLogLine(message: messageUtils.vivadoMessage): string {
    return (LOG_PREFIXES[message.severity] + ': ' + (message.id === undefined ? '' : '[' + message.id + '] ') + getText(message)).split('\n')[0];
}

function findGroup(groups: messageUtils.messageGroup[], key: string): messageUtils.messageGroup | undefined {
    for (const group of groups) {
        if (group.key === key) { return group; }

        const child: messageUtils.messageGroup | undefined = findGroup(group.groups, key);
        if (child !== undefined) { return child; }
    }

    return undefined;
}

function countMessages(group: messageUtils.messageGroup): { [severity: string]: number } {
    const counts: { [severity: string]: number } = {};
    const count = (child: messageUtils.messageGroup): void => {
        for (const message of child.messages) { counts[message.severity] = (counts[message.severity] ?? 0) + 1; }
        child.groups.forEach(count);
    };

    count(group);
    return counts;
}

function createMessage(severity: number, library: string, number: string, index: string, format: string, args: [string, number][] = []): messageUtils.databaseMessage {
    return { severity: severity, library: library, number: number, index: index, format: format, arguments: args.map(([value, type]) => ({ value: value, type: type, path: undefined })) };
}

test('decodes the messages of a message database', () => {
    const messages: messageUtils.databaseMessage[] = messageUtils.decodeMessageDatabase(fs.readFileSync(path.join(RUNS, 'synth_1', 'vivado.pb')));

    assert.equal(messages.length, 184);
    assert.deepEqual(messages[0], createMessage(5, 'common', '17-3922', '28168', 'A valid Vivado Design Suite %s license has been detected. Your current license is active and will expire on %s.', [['BASIC', 0], ['13-oct-2027', 0]]));
    assert.deepEqual(messages.find(message => message.number === '8-3848'), createMessage(6, 'oasys', '8-3848', '3422', 'Net %s in module/entity %s does not have driver.', [['undriven', 0], ['top', 0], ['C:/work/demo/user/src/top.vhd', 1], ['13', 2]]));

    // Vivado closes the database with a record of severity 1
    assert.deepEqual(messages[messages.length - 1], createMessage(1, '', '', '', 'End Record'));
});

test('decodes the complete messages of a database that is still written', () => {
    const data: Buffer = fs.readFileSync(path.join(RUNS, 'impl_1', 'init_design.pb'));
    const complete: messageUtils.databaseMessage[] = messageUtils.decodeMessageDatabase(data);
    const incomplete: messageUtils.databaseMessage[] = messageUtils.decodeMessageDatabase(data.subarray(0, data.length - 30));

    assert.ok(incomplete.length > 0 && incomplete.length < complete.length);
    assert.deepEqual(incomplete, complete.slice(0, incomplete.length));
    assert.deepEqual(messageUtils.decodeMessageDatabase(Buffer.from('no message database')), []);
});

test('formats the messages like the log of vivado', () => {
    const databases: [string, string][] = [
        [path.join(RUNS, 'synth_1', 'vivado.pb'), path.join(RUNS, 'synth_1', 'runme.log')],
        [path.join(RUNS, 'impl_1', 'init_design.pb'), path.join(RUNS, 'impl_1', 'runme.log')],
        [path.join(RUNS, 'impl_1', 'opt_design.pb'), path.join(RUNS, 'impl_1', 'runme.log')],
        [path.join(FIXTURES, 'prj', 'msg.cache', 'vhdl_vxs', 'analysis.pb'), path.join(FIXTURES, 'prj', 'msg.cache', 'vhdl_vxs', 'analysis.log')],
        [path.join(SIMULATION, 'xvhdl.pb'), path.join(SIMULATION, 'xvhdl.log')]
    ];

    for (const [database, log] of databases) {
        const logLines: string[] = fs.readFileSync(log, 'utf8').split(/\r?\n/);
        const messages: messageUtils.databaseMessage[] = messageUtils.decodeMessageDatabase(fs.readFileSync(database));
        const names: messageUtils.MessageNames = new messageUtils.MessageNames();

        names.addLog(logLines.join('\n'));
        names.learn(messages);

        let checkedMessages: number = 0;
        let differentTexts: number = 0;

        for (const message of messages) {
            const formattedMessage: messageUtils.vivadoMessage | undefined = messageUtils.formatMessage(message, names, path.dirname(database));
            if (formattedMessage === undefined || formattedMessage.severity === 'status') { continue; }

            // The log writes the text of the message catalog of vivado, which can be a newer wording of the format in the database
            // (e.g. "Will skip clock gating ..." is written as "Skipping clock gating ..."), the severity and the ID are the same
            const logLine: string = getLogLine(formattedMessage);
            const prefix: string = logLine.substring(0, logLine.indexOf(']') + 1);

            assert.ok(logLines.some(line => line.startsWith(prefix)), 'Message not in ' + log + ': ' + logLine);
            if (!logLines.includes(logLine)) { differentTexts++; }
            checkedMessages++;
        }

        assert.ok(checkedMessages >= 4, 'Only ' + checkedMessages + ' messages of ' + database);
        assert.ok(differentTexts <= 1, differentTexts + ' messages of ' + database + ' differ from the log');
    }
});

test('formats the arguments of a message', () => {
    const names: messageUtils.MessageNames = new messageUtils.MessageNames();
    const directory: string = path.join(FIXTURES, 'prj');
    const format = (text: string, args: [string, number][]): messageUtils.messagePart[] | undefined => messageUtils.formatMessage(createMessage(5, 'common', '17-1', '1', text, args), names, directory)?.parts;

    assert.deepEqual(format('%s%% done, %%s', [['100', 0]]), ['100% done, %s']);
    assert.deepEqual(format('missing %s and %s', [['one', 0]]), ['missing one and %s']);
    assert.deepEqual(format('Parsing XDC File [%s]', [['constr/top.xdc', 1]]), ['Parsing XDC File [', { text: 'constr/top.xdc', file: path.join(directory, 'constr', 'top.xdc'), line: undefined }, ']']);

    // Files referenced after the arguments of the format are appended like in the log
    assert.deepEqual(format('\nsynthesizing module \'%s\'\n', [['top', 0], ['src/top.vhd', 1], ['12', 2]]), ['synthesizing module \'top\' [', { text: 'src/top.vhd:12', file: path.join(directory, 'src', 'top.vhd'), line: 12 }, ']']);
});

test('shows status messages with ID and skips the plain output of vivado', () => {
    const names: messageUtils.MessageNames = new messageUtils.MessageNames();
    const format = (message: messageUtils.databaseMessage): messageUtils.vivadoMessage | undefined => messageUtils.formatMessage(message, names, FIXTURES);

    assert.deepEqual(format(createMessage(4, 'vivadotcl', '4-113', '53', 'Command: %s\n', [['opt_design', 0]])), { severity: 'status', id: undefined, parts: ['Command: opt_design'] });
    assert.equal(format(createMessage(4, 'common', '', '', 'Phase 1 Initialization | Checksum: 1b985e0b7')), undefined);
    assert.equal(format(createMessage(10, 'synth', '', '', 'Start Handling Custom Attributes')), undefined);
    assert.equal(format(createMessage(12, 'common', '17-268', '268', 'Time (s): cpu = 00:00:01')), undefined);
    assert.equal(format(createMessage(1, '', '', '', 'End Record')), undefined);
    assert.equal(format(createMessage(5, 'common', '17-1', '1', '\n')), undefined);

    // Messages of tcl scripts have an ID without number
    assert.equal(format(createMessage(5, 'runtcl', '', '6', 'Synthesis results are not added to the cache'))?.id, 'runtcl-6');
    assert.equal(format(createMessage(7, 'common', '17-55', '55', 'text'))?.severity, 'criticalWarning');
});

test('reads the names of the message IDs from the logs', () => {
    const names: messageUtils.MessageNames = new messageUtils.MessageNames();
    const message = (library: string, number: string, severity: number = 5): messageUtils.databaseMessage => createMessage(severity, library, number, '1', '');

    // Without log the known names of the libraries are used
    assert.equal(names.getName(message('oasys', '8-638')), 'Synth');
    assert.equal(names.getName(message('ipservices', '70-1')), 'Ipservices');

    names.addLog('INFO: [IP_Services 70-1] text\nWARNING: [Shape Builder 18-2] text [C:/a.xdc:1]\nnot a message [Opt 31-1]');
    assert.equal(names.getName(message('ipservices', '70-1')), 'IP_Services');
    assert.equal(names.getName(message('shape', '18-2')), 'Shape Builder');
    assert.equal(names.getName(message('opt', '31-1')), 'Opt');

    // Other messages of a library get the name found in the log, they aren't searched again
    assert.equal(names.needsName(message('ipservices', '70-2')), true);
    assert.equal(names.needsName(message('ipservices', '70-2', 4)), false);
    names.learn([message('ipservices', '70-1'), message('ipservices', '70-2')]);
    assert.equal(names.getName(message('ipservices', '70-2')), 'IP_Services');
    assert.equal(names.needsName(message('ipservices', '70-2')), false);
});

test('reads the messages of the simulation log', () => {
    const messages: messageUtils.vivadoMessage[] = messageUtils.parseLogMessages(fs.readFileSync(path.join(SIMULATION, 'simulate.log'), 'utf8'), SIMULATION);

    assert.deepEqual(messages.map(message => [message.severity, message.id, getText(message)]), [
        ['error', undefined, 'Fehler bei 1010 (Time: 20 ns, Process: /tb_top/stim) [C:/work/demo/user/sim/tb_top.vhd]'],
        ['info', undefined, 'Simulation fertig (Time: 30 ns, Process: /tb_top/stim) [C:/work/demo/user/sim/tb_top.vhd]'],
        ['info', 'VHDL-VXS', 'VCD file written: C:\\work\\demo\\prj\\msg.sim\\tb_top.vcd'],
        ['info', 'Common 17-206', 'Exiting xsim at Sat Oct 17 14:53:59 2026...']
    ]);

    const [compileError, failure] = messageUtils.parseLogMessages('ERROR: [VRFC 10-2989] \'b\' is not declared [src/tb.vhd:10]\nFailure: stopped\nsome output', SIMULATION);
    assert.deepEqual(compileError.parts, ['\'b\' is not declared [', { text: 'src/tb.vhd:10', file: path.join(SIMULATION, 'src', 'tb.vhd'), line: 10 }, ']']);
    assert.deepEqual(failure, { severity: 'error', id: undefined, parts: ['stopped'] });
});

test('finds the message files of a project', () => {
    const project: xpr.vivadoProject = xpr.readProject(PROJECT_FILE);
    const sources: messageUtils.messageSource[] = messageUtils.getMessageSources(project, true);

    // Only the active runs and the out-of-context runs of IPs are shown, the alternative run synth_2 and reports (*.pb) aren't
    assert.deepEqual(project.runs.map(run => [run.id, run.srcSet]), [['synth_1', 'sources_1'], ['synth_2', 'sources_1'], ['clk_wiz_0_synth_1', 'clk_wiz_0'], ['impl_1', undefined], ['clk_wiz_0_impl_1', undefined]]);
    assert.deepEqual(sources.map(source => source.path.join('/')), [
        'Vivado Commands/General Messages',
        'Elaborated Design/General Messages',
        'Synthesis/synth_1',
        'Synthesis/Out-of-Context Module Runs/clk_wiz_0_synth_1',
        'Implementation/Design Initialization',
        'Implementation/Opt Design',
        'Implementation/Post-Place Phys Opt Design',
        'Implementation/Post-Route Phys Opt Design',
        'Implementation/Write Bitstream',
        'Simulation/Compile',
        'Simulation/Elaborate',
        'Simulation/Simulate'
    ]);

    // The steps of the implementation are found in the log by their command
    assert.deepEqual(sources.filter(source => source.path[0] === 'Implementation').map(source => [path.basename(source.file), source.log?.search, source.log?.occurrence]), [
        ['init_design.pb', 'Command: link_design', 1],
        ['opt_design.pb', 'Command: opt_design', 1],
        ['phys_opt_design.pb', 'Command: phys_opt_design', 1],
        ['post_route_phys_opt_design.pb', 'Command: phys_opt_design', 2],
        ['write_bitstream.pb', 'Command: write_bitstream', 1]
    ]);

    assert.equal(sources[0].log?.file, path.join(FIXTURES, 'prj', 'msg.cache', 'vhdl_vxs', 'compile.log'));
    assert.equal(sources[2].log?.file, path.join(RUNS, 'synth_1', 'runme.log'));
    assert.ok(!messageUtils.getMessageSources(project, false).some(source => source.path[0] === 'Simulation'));
});

test('builds the message tree', () => {
    const project: xpr.vivadoProject = xpr.readProject(PROJECT_FILE);
    const categories: messageUtils.messageGroup[] = new messageUtils.MessageReader().read(messageUtils.getMessageSources(project, true), file => path.basename(file));

    assert.deepEqual(categories.map(category => category.label), ['Vivado Commands', 'Elaborated Design', 'Synthesis', 'Implementation', 'Simulation']);
    assert.deepEqual(categories[2].groups.map(group => group.key), ['Synthesis/synth_1', 'Synthesis/Out-of-Context Module Runs']);
    assert.deepEqual(countMessages(categories[1]), { info: 10, status: 8, error: 3 });
    assert.deepEqual(countMessages(categories[2]), { info: 24, status: 13, warning: 2, criticalWarning: 1 });
    assert.deepEqual(countMessages(categories[4]), { info: 7, status: 13, error: 3 });

    const synthesisRun: messageUtils.messageGroup = findGroup(categories, 'Synthesis/synth_1')!;
    assert.equal(synthesisRun.log?.file, path.join(RUNS, 'synth_1', 'runme.log'));
    assert.deepEqual(synthesisRun.files, [path.join(RUNS, 'synth_1', 'vivado.pb')]);
    assert.ok(synthesisRun.time > 0);

    // Links show the path converted by the view
    const warning: messageUtils.vivadoMessage = synthesisRun.messages.find(message => message.severity === 'warning')!;
    assert.equal(warning.id, 'Synth 8-3848');
    assert.deepEqual(warning.parts.map(part => typeof part === 'string' ? part : [part.text, part.line]), ['Net undriven in module/entity top does not have driver. [', ['top.vhd:13', 13], ']']);

    // The out-of-context run has no log, the names of the libraries are used
    assert.deepEqual(findGroup(categories, 'Synthesis/Out-of-Context Module Runs/clk_wiz_0_synth_1')?.messages.map(message => message.id), ['Common 17-3922', 'Common 17-206']);
});

test('reads changed message files again', () => {
    const tempDir: string = fs.mkdtempSync(path.join(os.tmpdir(), 'vhdl-vxs-messages-'));

    try {
        fs.cpSync(path.join(FIXTURES, 'prj'), tempDir, { recursive: true });

        const project: xpr.vivadoProject = xpr.readProject(path.join(tempDir, 'msg.xpr'));
        const reader: messageUtils.MessageReader = new messageUtils.MessageReader();
        const read = (): messageUtils.messageGroup[] => reader.read(messageUtils.getMessageSources(project, true));

        assert.equal(countMessages(findGroup(read(), 'Elaborated Design')!).error, 3);

        // A new analysis writes a new database, here the database of the simulation with two errors
        fs.copyFileSync(path.join(tempDir, 'msg.sim', 'sim_1', 'behav', 'xsim', 'xvhdl.pb'), messageUtils.getSessionFiles(project.projectFile, 'analysis').messageDb);
        assert.equal(countMessages(findGroup(read(), 'Elaborated Design')!).error, 2);

        assert.equal(messageUtils.deleteSessionFiles(project.projectFile, 'analysis'), true);
        assert.equal(findGroup(read(), 'Elaborated Design'), undefined);
        assert.notEqual(findGroup(read(), 'Vivado Commands'), undefined);
    }
    finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
    }
});

test('prepares the files of the vivado sessions', () => {
    const tempDir: string = fs.mkdtempSync(path.join(os.tmpdir(), 'vhdl-vxs-messages-'));

    try {
        const projectFile: string = path.join(tempDir, 'demo.xpr');
        const directory: string = path.join(tempDir, 'demo.cache', 'vhdl_vxs');

        // The folder is created if it doesn't exist
        assert.deepEqual(messageUtils.prepareSessionFiles(projectFile, 'analysis'), { messageDb: path.join(directory, 'analysis.pb'), log: path.join(directory, 'analysis.log') });
        assert.ok(fs.existsSync(directory));

        // The files of the last session and the backups of vivado are deleted
        for (const file of ['compile.pb', 'compile.log', 'compile_1234.backup.log', 'analysis.pb', 'compile_notes.txt']) {
            fs.writeFileSync(path.join(directory, file), '');
        }

        assert.deepEqual(messageUtils.prepareSessionFiles(projectFile, 'compile'), { messageDb: path.join(directory, 'compile.pb'), log: path.join(directory, 'compile.log') });
        assert.deepEqual(fs.readdirSync(directory).sort(), ['analysis.pb', 'compile_notes.txt']);
    }
    finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
    }
});
