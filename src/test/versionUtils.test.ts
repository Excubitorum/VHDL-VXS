import { test } from 'node:test';
import * as assert from 'node:assert/strict';

import { ForgejoRelease, getVsixUrl, isNewerVersion, parseVersion } from '../lib/VersionUtils';

test('parseVersion accepts major.minor.patch with optional v', () => {
    assert.deepEqual(parseVersion('1.2.0'), [1, 2, 0]);
    assert.deepEqual(parseVersion('v10.0.3'), [10, 0, 3]);
    assert.equal(parseVersion('1.2'), null);
    assert.equal(parseVersion('1.2.0-beta'), null);
});

test('isNewerVersion compares the parts numerically', () => {
    assert.equal(isNewerVersion('1.2.0', '1.1.5'), true);
    assert.equal(isNewerVersion('1.10.0', '1.9.9'), true);
    assert.equal(isNewerVersion('2.0.0', '1.99.99'), true);
    assert.equal(isNewerVersion('1.2.0', '1.2.0'), false);
    assert.equal(isNewerVersion('1.1.5', '1.2.0'), false);
    assert.equal(isNewerVersion('latest', '1.2.0'), false);
});

test('getVsixUrl returns the .vsix asset of a published release', () => {
    const release: ForgejoRelease = {
        tag_name: '1.2.0', html_url: 'https://example.org/releases/tag/1.2.0', draft: false, prerelease: false,
        assets: [
            { name: 'notes.txt', browser_download_url: 'https://example.org/notes.txt' },
            { name: 'vhdl-vxs-1.2.0.vsix', browser_download_url: 'https://example.org/vhdl-vxs-1.2.0.vsix' }
        ]
    };

    assert.equal(getVsixUrl(release), 'https://example.org/vhdl-vxs-1.2.0.vsix');
    assert.equal(getVsixUrl({ ...release, prerelease: true }), null);
    assert.equal(getVsixUrl({ ...release, assets: [] }), null);
});
