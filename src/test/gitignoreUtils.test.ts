import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { GITIGNORE_SECTIONS, gitignoreSection, mergeGitignore } from '../lib/GitignoreUtils';

const section: gitignoreSection = { name: 'Test', description: '', entries: ['*.runs/', 'ip/*', '!ip/*.xci'] };

test('creates all entries if the file is empty', () => {
    assert.deepEqual(mergeGitignore('', [section]), { content: '# Test\n*.runs/\nip/*\n!ip/*.xci\n', addedEntries: 3 });
});

test('adds only missing entries below the existing content', () => {
    assert.deepEqual(mergeGitignore('node_modules/\n*.runs/', [section]), { content: 'node_modules/\n*.runs/\n\n# Test\nip/*\n!ip/*.xci\n', addedEntries: 2 });
});

test('adds a negation again if an entry before it is added', () => {
    assert.equal(mergeGitignore('*.runs/\n!ip/*.xci\n', [section]).content, '*.runs/\n!ip/*.xci\n\n# Test\nip/*\n!ip/*.xci\n');
});

test('keeps the file if all entries exist', () => {
    const content: string = '# mine\n  *.runs/\nip/*\n!ip/*.xci\n';
    assert.deepEqual(mergeGitignore(content, [section]), { content: content, addedEntries: 0 });
});

test('keeps CRLF line endings', () => {
    assert.equal(mergeGitignore('a\r\n', [section]).content, 'a\r\n\r\n# Test\r\n*.runs/\r\nip/*\r\n!ip/*.xci\r\n');
});

test('merging twice adds nothing', () => {
    const first: string = mergeGitignore('', GITIGNORE_SECTIONS).content;
    assert.equal(mergeGitignore(first, GITIGNORE_SECTIONS).addedEntries, 0);
});
