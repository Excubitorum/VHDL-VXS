import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as path from 'path';
import * as xpr from '../lib/XprUtils';
import { isTestbenchFile } from '../lib/HdlUtils';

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

/**
 * @brief Creates a project with the given files (relative to the project root), the files are referenced directly (not imported)
 */
function createProject(designFiles: string[], simulationFiles: string[], designTop: string): xpr.vivadoProject {
    const fileNodes = (files: string[]): string => files.map(file => '<File Path="$PPRDIR/../' + file + '"><FileInfo/></File>').join('');

    return xpr.parseProject(PROJECT_FILE, '<?xml version="1.0"?><Project><Configuration><Option Name="ActiveSimSet" Val="sim_1"/></Configuration><FileSets>'
        + '<FileSet Name="sources_1" Type="DesignSrcs">' + fileNodes(designFiles) + '<Config><Option Name="TopModule" Val="' + designTop + '"/></Config></FileSet>'
        + '<FileSet Name="sim_1" Type="SimulationSrcs">' + fileNodes(simulationFiles) + '</FileSet>'
        + '</FileSets></Project>');
}

test('gets the file declaring the top level of the design sources', () => {
    const project: xpr.vivadoProject = xpr.readProject(PROJECT_FILE);

    assert.equal(relativePath(xpr.getTopLevelFile(project)!.path), 'src/top.vhd');

    // A testbench in the design sources can become the top level (vivado selects the highest design unit of the hierarchy)
    const testbenchProject: xpr.vivadoProject = createProject(['src/top.vhd', 'sim/tb_top.vhd'], [], 'tb_top');
    const topLevelFile: xpr.vivadoProjectFile = xpr.getTopLevelFile(testbenchProject)!;

    assert.equal(relativePath(topLevelFile.path), 'sim/tb_top.vhd');
    assert.equal(isTestbenchFile(topLevelFile.path), true);
    assert.equal(isTestbenchFile(xpr.getTopLevelFile(project)!.path), false);

    // No file declares the top level or no top level is set
    assert.equal(xpr.getTopLevelFile(createProject(['src/top.vhd'], [], 'missing')), undefined);
    assert.equal(xpr.getTopLevelFile(createProject(['src/top.vhd'], [], '')), undefined);
});

test('plans to add a new file to the simulation sources', () => {
    const project: xpr.vivadoProject = xpr.readProject(PROJECT_FILE);
    const plan: xpr.simulationSourcePlan = xpr.planSimulationSource(project, path.join(PROJECT_ROOT, 'sim', 'new_model.vhd'));

    assert.deepEqual(plan, { designFiles: [], importedCopies: [], add: true });
});

test('plans to replace a copy imported into the simulation sources by the file itself', () => {
    const project: xpr.vivadoProject = xpr.readProject(PROJECT_FILE);
    const plan: xpr.simulationSourcePlan = xpr.planSimulationSource(project, path.join(PROJECT_ROOT, 'sim', 'tb_top.vhd'));

    assert.equal(plan.add, true);
    assert.equal(plan.designFiles.length, 0);
    assert.deepEqual(plan.importedCopies.map(file => [file.fileSet, relativePath(file.path)]), [['sim_1', 'prj/demo.srcs/sim_1/imports/sim/tb_top.vhd']]);
});

test('plans to move a testbench from the design sources to the simulation sources', () => {
    // A testbench that was added to the design sources
    const project: xpr.vivadoProject = createProject(['src/top.vhd', 'sim/tb_top.vhd'], [], 'tb_top');
    const plan: xpr.simulationSourcePlan = xpr.planSimulationSource(project, path.join(PROJECT_ROOT, 'sim', 'tb_top.vhd'));

    assert.equal(plan.add, true);
    assert.deepEqual(plan.designFiles.map(file => [file.fileSet, relativePath(file.path)]), [['sources_1', 'sim/tb_top.vhd']]);
    assert.equal(plan.importedCopies.length, 0);
});

test('plans nothing for files that are part of the simulation sources already', () => {
    const project: xpr.vivadoProject = createProject(['src/top.vhd'], ['sim/tb_top.vhd'], 'top');
    const plan: xpr.simulationSourcePlan = xpr.planSimulationSource(project, path.join(PROJECT_ROOT, 'sim', 'tb_top.vhd'));

    assert.deepEqual(plan, { designFiles: [], importedCopies: [], add: false });

    // A file that is part of both file sets is only removed from the design sources
    const duplicateProject: xpr.vivadoProject = createProject(['src/top.vhd', 'sim/tb_top.vhd'], ['sim/tb_top.vhd'], 'top');
    const duplicatePlan: xpr.simulationSourcePlan = xpr.planSimulationSource(duplicateProject, path.join(PROJECT_ROOT, 'sim', 'tb_top.vhd'));

    assert.equal(duplicatePlan.add, false);
    assert.deepEqual(duplicatePlan.designFiles.map(file => file.fileSet), ['sources_1']);
});
