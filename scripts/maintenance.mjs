// Maintenance releases: increments the patch version if the dependency updates (Renovate) since the last release change the
// bundled extension. Run by .forgejo/workflows/release.yml on schedule, when the version in package.json is already released.
//
// Nothing is changed if
// - files in src/ or res/ or package.json outside of the dependencies changed since the release: such changes need a new
//   version and a changelog entry by hand,
// - the bundle (out/extension.js) is identical to the bundle of the release (e.g. only linters, types or the CI were updated).
//   The bundle of the release is built again from its tag in a temporary worktree (esbuild builds are reproducible).
// Otherwise the patch version in package.json and package-lock.json is incremented and a section with the updated dependencies
// is added to CHANGELOG.md. VERSION, BUMPED and PUBLISH are written to $GITHUB_ENV for the next steps of the workflow.
//
// Usage: node scripts/maintenance.mjs [--dry-run]

import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const dryRun = process.argv.includes('--dry-run');

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
const npm = (cwd, ...args) => execFileSync('npm', args, { cwd, stdio: ['ignore', 'ignore', 'inherit'], shell: process.platform === 'win32' });

function finish(message) {
    console.log(message);
    process.exit(0);
}

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const tag = pkg.version;

// Changes since the release
const changed = git('diff', '--name-only', tag, '--').split('\n').filter(Boolean);
if (changed.length === 0) { finish('Nothing changed since ' + tag); }

const releasedPkg = JSON.parse(git('show', tag + ':package.json'));
const withoutDependencies = ({ dependencies, devDependencies, ...rest }) => JSON.stringify(rest);
const manual = changed.filter(file => /^(src|res)\//.test(file));
if (withoutDependencies(pkg) !== withoutDependencies(releasedPkg)) { manual.push('package.json (outside of the dependencies)'); }
if (manual.length > 0) {
    finish('::warning::Changes since ' + tag + ' need a new version and a changelog entry by hand: ' + manual.join(', '));
}

// Bundle of this commit and of the release
const bundle = buildBundle('.');
if (bundle.equals(buildReleasedBundle(tag))) { finish('The bundle is identical to the release ' + tag + ', no new version'); }

// Updated dependencies (installed versions from package-lock.json)
const releasedLock = JSON.parse(git('show', tag + ':package-lock.json'));
const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));
const runtime = listUpdates(Object.keys({ ...releasedPkg.dependencies, ...pkg.dependencies }), releasedLock, lock);
const tools = listUpdates(Object.keys({ ...releasedPkg.devDependencies, ...pkg.devDependencies }), releasedLock, lock);

const notes = [];
if (runtime.length > 0) { notes.push('* Updated dependencies: ' + runtime.join(', ') + '.'); }
if (tools.length > 0) { notes.push('* Built with updated tools: ' + tools.join(', ') + '.'); }
if (notes.length === 0) { notes.push('* Updated indirect dependencies.'); }

const [major, minor, patch] = tag.split('.').map(Number);
const version = major + '.' + minor + '.' + (patch + 1);
if (dryRun) { finish('Would release ' + version + ':\n' + notes.join('\n')); }

// New version and changelog section
npm('.', 'version', version, '--no-git-tag-version');
const changelog = fs.readFileSync('CHANGELOG.md', 'utf8');
const section = '## ' + version + '\n\n' + notes.join('\n') + '\n\n';
const index = changelog.indexOf('\n## ');
fs.writeFileSync('CHANGELOG.md', index < 0 ? changelog.trimEnd() + '\n\n' + section : changelog.slice(0, index + 1) + section + changelog.slice(index + 1));

if (process.env.GITHUB_ENV) { fs.appendFileSync(process.env.GITHUB_ENV, 'VERSION=' + version + '\nBUMPED=true\nPUBLISH=true\n'); }
console.log('New version ' + version + ':\n' + notes.join('\n'));

/**
 * Builds the bundle like the release (vscode:prepublish) and returns out/extension.js
 */
function buildBundle(folder) {
    npm(folder, 'run', 'vscode:prepublish');
    return fs.readFileSync(path.join(folder, 'out', 'extension.js'));
}

/**
 * Builds the bundle of a release from its tag, with the dependencies of its package-lock.json
 */
function buildReleasedBundle(version) {
    const folder = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'vhdl-vxs-')), version);
    git('worktree', 'add', '--detach', folder, version);
    try {
        npm(folder, 'ci');
        return buildBundle(folder);
    }
    finally {
        git('worktree', 'remove', '--force', folder);
        fs.rmSync(path.dirname(folder), { recursive: true, force: true });
    }
}

/**
 * Lists the packages with a different installed version, e.g. "`esbuild` 0.25.1 → 0.25.2"
 */
function listUpdates(names, before, after) {
    const installed = (lockFile, name) => lockFile.packages?.['node_modules/' + name]?.version;
    return [...new Set(names)].sort()
        .filter(name => installed(before, name) !== installed(after, name))
        .map(name => '`' + name + '` ' + (installed(before, name) ?? '(new)') + ' → ' + (installed(after, name) ?? '(removed)'));
}
