import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as path from 'path';
import * as xpr from '../lib/XprUtils';

const FIXTURES: string = path.join(__dirname, '..', '..', 'test-fixtures');
const PROJECT_ROOT: string = path.join(FIXTURES, 'project');
const PROJECT_FILE: string = path.join(PROJECT_ROOT, 'prj', 'demo.xpr');

function relativePath(filePath: string): string {
    return path.relative(PROJECT_ROOT, filePath).replaceAll('\\', '/');
}

test('reads the project configuration', () => {
    const project: xpr.vivadoProject = xpr.readProject(PROJECT_FILE);

    assert.equal(project.name, 'demo');
    assert.equal(project.projectFile, PROJECT_FILE);
    assert.equal(project.projectDir, path.dirname(PROJECT_FILE));
    assert.equal(project.part, 'xc7s50csga324-1');
    assert.equal(project.boardPart, 'digilentinc.com:arty-s7-50:part0:1.1');
    assert.equal(project.targetLanguage, 'VHDL');
    assert.equal(project.targetSimulator, 'XSim');
    assert.equal(project.defaultLib, 'xil_defaultlib');
    assert.equal(project.activeSimSet, 'sim_1');
});

test('reads all file sets with tops', () => {
    const project: xpr.vivadoProject = xpr.readProject(PROJECT_FILE);

    assert.deepEqual(project.fileSets.map(fileSet => [fileSet.name, fileSet.type, fileSet.top]), [
        ['sources_1', 'DesignSrcs', 'top'],
        ['constrs_1', 'Constrs', undefined],
        ['sim_1', 'SimulationSrcs', 'tb_top'],
        ['utils_1', 'Utils', undefined]
    ]);

    assert.equal(xpr.getTopLevel(project), 'top');
    assert.equal(xpr.getDesignFileSet(project)?.name, 'sources_1');
    assert.equal(xpr.getConstraintFileSet(project)?.name, 'constrs_1');
    assert.equal(xpr.getSimulationFileSet(project)?.name, 'sim_1');
});

test('resolves file paths, file types and file states', () => {
    const project: xpr.vivadoProject = xpr.readProject(PROJECT_FILE);
    const designFiles: xpr.vivadoProjectFile[] = xpr.getDesignFileSet(project)!.files;

    assert.deepEqual(designFiles.map(file => [relativePath(file.path), file.fileType, file.enabled, file.unused, file.fileSet]), [
        ['src/counter_pkg.vhd', 'VHDL 2008', true, false, 'sources_1'],
        ['src/top.vhd', 'VHDL 2008', true, false, 'sources_1'],
        ['src/legacy.v', 'SystemVerilog', true, true, 'sources_1'],
        ['src/modern.sv', 'SystemVerilog', true, false, 'sources_1'],
        ['src/old.vhd', 'VHDL', false, false, 'sources_1']
    ]);

    const constraintFiles: xpr.vivadoProjectFile[] = xpr.getConstraintFileSet(project)!.files;
    assert.deepEqual(constraintFiles.map(file => [relativePath(file.path), file.fileType]), [['constr/top.xdc', 'XDC']]);
});

test('resolves files imported into the project', () => {
    const project: xpr.vivadoProject = xpr.readProject(PROJECT_FILE);
    const simulationFile: xpr.vivadoProjectFile = xpr.getSimulationFileSet(project)!.files[0];

    assert.equal(relativePath(simulationFile.path), 'prj/demo.srcs/sim_1/imports/sim/tb_top.vhd');
    assert.equal(relativePath(simulationFile.importedFrom!), 'sim/tb_top.vhd');
    assert.equal(simulationFile.fileType, 'VHDL 2008');
});

test('finds project files by path and by import origin', () => {
    const project: xpr.vivadoProject = xpr.readProject(PROJECT_FILE);

    assert.equal(xpr.findProjectFiles(project, path.join(PROJECT_ROOT, 'src', 'top.vhd')).length, 1);
    assert.equal(xpr.findProjectFiles(project, path.join(PROJECT_ROOT, 'sim', 'tb_top.vhd'))[0]?.fileSet, 'sim_1');
    assert.equal(xpr.findProjectFiles(project, path.join(PROJECT_ROOT, 'src', 'missing.vhd')).length, 0);

    if (process.platform === 'win32') {
        assert.equal(xpr.findProjectFiles(project, path.join(PROJECT_ROOT, 'SRC', 'TOP.VHD')).length, 1);
    }
});

test('gets the active synthesis and implementation run', () => {
    const project: xpr.vivadoProject = xpr.readProject(PROJECT_FILE);

    const synthesisRun: xpr.vivadoRun | undefined = xpr.getSynthesisRun(project);
    assert.equal(synthesisRun?.id, 'synth_1');
    assert.equal(relativePath(synthesisRun!.directory), 'prj/demo.runs/synth_1');

    const implementationRun: xpr.vivadoRun | undefined = xpr.getImplementationRun(project);
    assert.equal(implementationRun?.id, 'impl_1');
    assert.equal(implementationRun?.synthRun, 'synth_1');
    assert.equal(relativePath(implementationRun!.directory), 'prj/demo.runs/impl_1');
});

test('gets the common file type of a language', () => {
    const project: xpr.vivadoProject = xpr.readProject(PROJECT_FILE);

    assert.equal(xpr.getCommonFileType(project, xpr.VHDL_FILE_TYPES), 'Mixed (VHDL, VHDL 2008)');
    assert.equal(xpr.getCommonFileType(project, xpr.VERILOG_FILE_TYPES), 'SystemVerilog');
    assert.equal(xpr.getCommonFileType(project, ['Verilog Header']), 'None');
});

test('resolves vivado path variables', () => {
    const projectDir: string = path.join(PROJECT_ROOT, 'prj');

    assert.equal(xpr.resolveProjectPath('$PPRDIR/../src/a.vhd', projectDir, 'demo'), path.join(PROJECT_ROOT, 'src', 'a.vhd'));
    assert.equal(xpr.resolveProjectPath('$PSRCDIR/sources_1/new/b.vhd', projectDir, 'demo'), path.join(projectDir, 'demo.srcs', 'sources_1', 'new', 'b.vhd'));
    assert.equal(xpr.resolveProjectPath('$PRUNDIR/impl_1', projectDir, 'demo'), path.join(projectDir, 'demo.runs', 'impl_1'));
    assert.equal(xpr.resolveProjectPath('../c.vhd', projectDir, 'demo'), path.join(PROJECT_ROOT, 'c.vhd'));
});

test('rejects files that are no vivado projects', () => {
    assert.throws(() => xpr.parseProject(PROJECT_FILE, '<?xml version="1.0"?><Other/>'));
});
