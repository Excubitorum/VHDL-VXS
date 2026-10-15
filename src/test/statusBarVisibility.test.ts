import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { getStatusBarVisibility } from '../lib/StatusBarVisibility';

test('shows nothing in workspaces without vivado projects', () => {
    assert.deepEqual(getStatusBarVisibility(false, false, true), { projectSelection: false, projectTools: false, xsim: false });
});

test('shows only the project selection until a project is selected', () => {
    assert.deepEqual(getStatusBarVisibility(true, false, true), { projectSelection: true, projectTools: false, xsim: false });
});

test('shows all buttons after a project was selected', () => {
    assert.deepEqual(getStatusBarVisibility(true, true, true), { projectSelection: true, projectTools: true, xsim: true });
});

test('hides the XSim buttons if the XSim integration is disabled', () => {
    assert.deepEqual(getStatusBarVisibility(true, true, false), { projectSelection: true, projectTools: true, xsim: false });
});
