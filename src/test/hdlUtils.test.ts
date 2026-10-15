import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as path from 'path';
import * as hdl from '../lib/HdlUtils';

const FIXTURES: string = path.join(__dirname, '..', '..', 'test-fixtures');

function fixture(...parts: string[]): string {
    return path.join(FIXTURES, ...parts);
}

test('extracts entity names and ignores comments', () => {
    assert.deepEqual(hdl.extractDesignUnitNames(fixture('hdl', 'alu.vhd')), ['alu']);
    assert.deepEqual(hdl.extractDesignUnitNames(fixture('hdl', 'multi.vhd')), ['first', 'second']);
    assert.deepEqual(hdl.extractDesignUnitNames(fixture('project', 'src', 'top.vhd')), ['top']);
    assert.deepEqual(hdl.extractDesignUnitNames(fixture('project', 'src', 'counter_pkg.vhd')), []);
});

test('extracts verilog module names and ignores comments', () => {
    assert.deepEqual(hdl.extractDesignUnitNames(fixture('hdl', 'adder.v')), ['adder']);
    assert.deepEqual(hdl.extractDesignUnitNames(fixture('hdl', 'bench.v')), ['bench']);
    assert.deepEqual(hdl.extractDesignUnitNames(fixture('project', 'src', 'modern.sv')), ['modern']);
});

test('returns no design units for other files', () => {
    assert.deepEqual(hdl.extractDesignUnitNames(fixture('project', 'constr', 'top.xdc')), []);
    assert.deepEqual(hdl.extractDesignUnitNames(fixture('hdl', 'missing.vhd')), []);
});

test('detects testbenches by name', () => {
    assert.equal(hdl.isTestbenchFile(fixture('project', 'sim', 'tb_top.vhd')), true);
    assert.equal(hdl.isTestbenchFile(fixture('hdl', 'tb_mod.sv')), true);
    assert.equal(hdl.isTestbenchFile(fixture('hdl', 'counter_tb.vhd')), true);
});

test('detects testbenches without ports', () => {
    assert.equal(hdl.isTestbenchFile(fixture('hdl', 'counter_test.vhd')), true);
    assert.equal(hdl.isTestbenchFile(fixture('hdl', 'bench.v')), true);
});

test('detects design files with ports', () => {
    assert.equal(hdl.isTestbenchFile(fixture('hdl', 'alu.vhd')), false);
    assert.equal(hdl.isTestbenchFile(fixture('hdl', 'adder.v')), false);
    assert.equal(hdl.isTestbenchFile(fixture('project', 'src', 'top.vhd')), false);
    assert.equal(hdl.isTestbenchFile(fixture('project', 'constr', 'top.xdc')), false);
});
