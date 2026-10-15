import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';
import { runTests } from '@vscode/test-electron';

/*
 * Runs the integration tests in a separate vs code instance. Vivado must be installed.
 *
 * Environment variables:
 *   VXS_TEST_WORKSPACE  Folder containing a vivado project (prj/vtest.xpr) with the sources of the test project (required)
 *   VXS_TEST_VSCODE     Path to a vs code executable, if not set vs code is downloaded
 *   VXS_TEST_COMPILE    Set to 1 to also run the complete compilation (takes some minutes)
 */
async function main(): Promise<void> {
    const workspace: string | undefined = process.env.VXS_TEST_WORKSPACE;

    if (workspace === undefined) {
        console.error('Set VXS_TEST_WORKSPACE to the folder of the test project!');
        process.exit(1);
    }

    const userDataDir: string = fs.mkdtempSync(path.join(os.tmpdir(), 'vhdl-vxs-vscode-'));

    try {
        await runTests({
            vscodeExecutablePath: process.env.VXS_TEST_VSCODE,
            extensionDevelopmentPath: path.resolve(__dirname, '..', '..', '..'),
            extensionTestsPath: path.resolve(__dirname, 'suite'),
            extensionTestsEnv: { VXS_TEST_COMPILE: process.env.VXS_TEST_COMPILE ?? '' },
            launchArgs: [workspace, '--disable-extensions', '--user-data-dir', userDataDir, '--skip-welcome', '--skip-release-notes', '--disable-workspace-trust']
        });
    }
    catch (err) {
        console.error('Integration tests failed: ' + String(err));
        process.exitCode = 1;
    }
    finally {
        fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 1000 });
    }
}

main();
