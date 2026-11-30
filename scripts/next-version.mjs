// Next version: run by .forgejo/workflows/release.yml for a push to master, when the version in package.json is already
// released (its tag exists). Increments the version and adds its section to CHANGELOG.md:
// - minor version if the subject of a commit since the release starts with "feat:" (or "feat(scope):"), else patch version,
// - the section lists the subjects of the commits (without a prefix like "feat:" or "fix:") and the updated dependencies
//   (installed versions from package-lock.json).
// Commits of Renovate are not listed. If all commits since the release are from Renovate, there is a new version only if the
// bundle (out/extension.js) changed, not e.g. for updates of linters, types or the CI. The bundle of the release is built
// again from its tag in a temporary worktree (esbuild builds are reproducible).
// VERSION, BUMPED and PUBLISH are written to $GITHUB_ENV for the next steps of the workflow.
//
// Usage: node scripts/next-version.mjs [--dry-run]

import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const dryRun = process.argv.includes('--dry-run');

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
const npm = (cwd, ...args) => execFileSync('npm', args, { cwd, stdio: ['ignore', 'ignore', 'inherit'], shell: process.platform === 'win32' });

// Conventional prefix of a commit subject, e.g. "feat: ", "fix(formatter): "
const PREFIX = /^(feat|fix|perf|refactor|docs|style|test|build|ci|chore|revert)(\([^)]*\))?!?:\s*/i;

function finish(message) {
    console.log(message);
    process.exit(0);
}

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const tag = pkg.version;

// Commits since the release (without merge commits), oldest first
const commits = git('log', '--no-merges', '--reverse', '--format=%an%x1f%ae%x1f%s', tag + '..HEAD')
    .split('\n').filter(Boolean)
    .map(line => {
        const [name, email, subject] = line.split('\x1f');
        return { renovate: /renovate/i.test(name + ' ' + email), subject };
    });
if (commits.length === 0) { finish('Nothing changed since ' + tag); }
const own = commits.filter(commit => !commit.renovate);

// Only updates of Renovate: a new version only if they change the bundle
if (own.length === 0 && buildBundle('.').equals(buildReleasedBundle(tag))) {
    finish('Only updates of Renovate since ' + tag + ' and the bundle is identical, no new version');
}

// Updated dependencies (installed versions from package-lock.json)
const releasedPkg = JSON.parse(git('show', tag + ':package.json'));
const releasedLock = JSON.parse(git('show', tag + ':package-lock.json'));
const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));
const runtime = listUpdates(Object.keys({ ...releasedPkg.dependencies, ...pkg.dependencies }), releasedLock, lock);
const tools = listUpdates(Object.keys({ ...releasedPkg.devDependencies, ...pkg.devDependencies }), releasedLock, lock);

const notes = own.map(commit => '* ' + toNote(commit.subject));
if (runtime.length > 0) { notes.push('* Updated dependencies: ' + runtime.join(', ') + '.'); }
if (tools.length > 0) { notes.push('* Built with updated tools: ' + tools.join(', ') + '.'); }
if (notes.length === 0) { notes.push('* Updated indirect dependencies.'); }

const feature = own.some(commit => /^feat(\([^)]*\))?!?:/i.test(commit.subject));
const [major, minor, patch] = tag.split('.').map(Number);
const version = feature ? major + '.' + (minor + 1) + '.0' : major + '.' + minor + '.' + (patch + 1);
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
 * Changelog line of a commit subject: without the conventional prefix, capitalized, with a full stop
 */
function toNote(subject) {
    const text = subject.replace(PREFIX, '').trim() || subject.trim();
    return text.charAt(0).toUpperCase() + text.slice(1) + (/[.!?]$/.test(text) ? '' : '.');
}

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
