// These are tests of the verification runner only. Synthetic workspace files
// and fake pnpm commands below do not constitute Expo/Nest/WebRTC validation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { defaultExecutor, inspectWorkspace, runVerification } from './verify.mjs';

const config = JSON.parse(readFileSync(new URL('../config/verify-targets.json', import.meta.url), 'utf8'));
const quiet = { write() {} };
const syntheticPnpmVersion = '10.0.0'; // Fixture only, not a recommended/pinned production version.

function put(root, relative, content) {
  const filename = path.join(root, relative);
  mkdirSync(path.dirname(filename), { recursive: true });
  writeFileSync(filename, typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`);
}

function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'webrtc-harness-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  put(root, 'package.json', { private: true, packageManager: `pnpm@${syntheticPnpmVersion}` });
  put(root, '.node-version', `${process.versions.node}\n`);
  put(root, 'pnpm-workspace.yaml', "packages:\n  - 'apps/*'\n  - 'packages/*'\n");
  put(root, 'pnpm-lock.yaml', `lockfileVersion: '9.0'\nimporters:\n  .: {}\n${config.targets.map(target => `  ${target.directory}:\n    dependencies: {}`).join('\n')}\n`);
  put(root, 'config/verify-targets.json', config);
  for (const target of config.targets) {
    put(root, `${target.directory}/package.json`, {
      name: target.name,
      scripts: Object.fromEntries(target.scripts.map(script => [script,
        script === 'lint' ? 'eslint .' : script === 'test' ? 'vitest run' : script === 'build:web' ? 'expo export --platform web' : 'tsc --noEmit',
      ])),
    });
    put(root, `${target.directory}/src/fixture.spec.ts`, '// Synthetic discovery file; not an application test.\n');
  }
  return root;
}

function mutatePackage(root, directory, transform) {
  const file = path.join(root, directory, 'package.json');
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  transform(manifest);
  put(root, `${directory}/package.json`, manifest);
}

function versionOnly(args) {
  assert.deepEqual(args, ['--version'], 'preflight must not run application commands');
  return { status: 0, stdout: `${syntheticPnpmVersion}\n` };
}

function subprocessExecutor(root, failAt = null) {
  put(root, 'fake-pnpm.mjs', `
    import { appendFileSync } from 'node:fs';
    const args = process.argv.slice(2);
    appendFileSync('invocations.jsonl', JSON.stringify(args) + '\\n');
    if (args.length === 1 && args[0] === '--version') {
      process.stdout.write(${JSON.stringify(syntheticPnpmVersion)} + '\\n');
    } else {
      const expected = args.length === 4 && args[0] === '--dir' && args[2] === 'run';
      if (!expected) process.exit(41);
      const failAt = ${JSON.stringify(failAt)};
      if (failAt && args[1] === failAt.directory && args[3] === failAt.script) {
        process.stderr.write('Synthetic command failure\\n'); process.exit(7);
      }
      process.stdout.write('Synthetic command success; no app code executed\\n');
    }
  `);
  return (args, options) => spawnSync(process.execPath, [path.join(root, 'fake-pnpm.mjs'), ...args], {
    cwd: root, encoding: 'utf8', shell: false, timeout: options.timeoutMs,
  });
}

test('preflight accepts all explicit targets and runs only the version check', t => {
  const root = fixture(t);
  const report = runVerification({ root, preflight: true, execute: versionOnly, output: quiet });
  assert.equal(report.status, 'passed');
  assert.equal(report.commands.length, 1);
  assert.equal(report.mode, 'preflight');
});

test('unscaffolded workspace fails without running any command', t => {
  const root = fixture(t);
  rmSync(path.join(root, 'apps/client'), { recursive: true });
  let commands = 0;
  const report = runVerification({ root, execute() { commands++; }, output: quiet });
  assert.equal(report.status, 'failed');
  assert.ok(report.errors.some(error => error.includes('apps/client/package.json')));
  assert.equal(commands, 0);
  assert.equal(JSON.parse(readFileSync(path.join(root, '.artifacts/validation/latest.json'), 'utf8')).status, 'failed');
});

test('missing script fails instead of being skipped by recursive pnpm', t => {
  const root = fixture(t);
  mutatePackage(root, 'apps/api', manifest => { delete manifest.scripts.test; });
  const result = inspectWorkspace(root);
  assert.ok(result.errors.some(error => error.includes('missing script test')));
});

test('missing tests fail even when a test command is present', t => {
  const root = fixture(t);
  rmSync(path.join(root, 'packages/transfer-core/src/fixture.spec.ts'));
  assert.ok(inspectWorkspace(root).errors.some(error => error.includes('no nonempty .test/.spec')));
});

test('unsafe no-test-success flags and placeholder scripts are rejected', t => {
  const root = fixture(t);
  mutatePackage(root, 'apps/client', manifest => { manifest.scripts.test = 'jest --passWithNoTests'; });
  mutatePackage(root, 'apps/api', manifest => { manifest.scripts.build = 'echo done'; });
  const errors = inspectWorkspace(root).errors;
  assert.equal(errors.filter(error => error.includes('placeholder or skip-success')).length, 2);
});

test('test introspection and help/version-only build checks cannot pass preflight', t => {
  const root = fixture(t);
  const cases = [
    ['test', 'jest --listTests'],
    ['test', 'jest --version'],
    ['test', 'vitest run --help'],
    ['lint', 'eslint --print-config src/index.ts'],
    ['typecheck', 'tsc -v'],
    ['build', 'tsc --help'],
  ];
  for (const [script, command] of cases) {
    mutatePackage(root, 'packages/protocol', manifest => { manifest.scripts[script] = command; });
    assert.ok(inspectWorkspace(root).errors.some(error => error.includes(`${script}: help/version/list/config/dry-run`)), command);
    mutatePackage(root, 'packages/protocol', manifest => {
      manifest.scripts[script] = script === 'test' ? 'vitest run' : script === 'lint' ? 'eslint .' : 'tsc --noEmit';
    });
  }
});

test('defaultExecutor invokes a pnpm.cjs entry with untouched array arguments', t => {
  const root = fixture(t);
  put(root, 'fake bin/pnpm.cjs', 'process.stdout.write(JSON.stringify(process.argv.slice(2)));\n');
  const originalExecPath = process.env.npm_execpath;
  t.after(() => {
    if (originalExecPath === undefined) delete process.env.npm_execpath;
    else process.env.npm_execpath = originalExecPath;
  });
  process.env.npm_execpath = path.join(root, 'fake bin/pnpm.cjs');
  const args = ['--dir', 'folder with spaces; $(never-executed)', 'run', 'test'];
  const result = defaultExecutor(args, { cwd: root, timeoutMs: 5000 });
  assert.equal(result.status, 0, result.error?.message);
  assert.deepEqual(JSON.parse(result.stdout), args);
});

test('watch mode and lint auto-fix cannot be used as CI checks', t => {
  const root = fixture(t);
  mutatePackage(root, 'apps/api', manifest => {
    manifest.scripts.test = 'jest --watchAll';
    manifest.scripts.lint = 'eslint . --fix';
  });
  const errors = inspectWorkspace(root).errors;
  assert.ok(errors.some(error => error.includes('without watch')));
  assert.ok(errors.some(error => error.includes('without --fix')));
});

test('missing and nonexact runtime pins plus a missing lockfile are rejected', t => {
  const root = fixture(t);
  put(root, 'package.json', { packageManager: 'pnpm@latest' });
  put(root, '.node-version', 'lts/*\n');
  rmSync(path.join(root, 'pnpm-lock.yaml'));
  const errors = inspectWorkspace(root).errors;
  assert.ok(errors.some(error => error.includes('exact, verified pnpm')));
  assert.ok(errors.some(error => error.includes('exact Node')));
  assert.ok(errors.some(error => error.includes('pnpm-lock.yaml') && error.includes('ENOENT')));
});

test('runtime Node mismatch and pnpm mismatch are reported separately', t => {
  const root = fixture(t);
  assert.ok(inspectWorkspace(root, '0.0.0').errors.some(error => error.includes('Node mismatch')));
  const report = runVerification({ root, preflight: true, execute: () => ({ status: 0, stdout: '0.0.0\n' }), output: quiet });
  assert.equal(report.status, 'failed');
  assert.ok(report.errors.some(error => error.includes('pnpm mismatch')));
});

test('lockfile must contain every expected importer', t => {
  const root = fixture(t);
  const file = path.join(root, 'pnpm-lock.yaml');
  writeFileSync(file, readFileSync(file, 'utf8').replace('  apps/client:', '  apps/other:'));
  assert.ok(inspectWorkspace(root).errors.some(error => error.includes('importer apps/client is missing')));
});

test('target configuration cannot silently remove the client checks', t => {
  const root = fixture(t);
  put(root, 'config/verify-targets.json', { ...config, targets: config.targets.filter(target => target.directory !== 'apps/client') });
  assert.ok(inspectWorkspace(root).errors.some(error => error.includes('required target apps/client is missing')));
});

test('target traversal and duplicate targets fail preflight', t => {
  const root = fixture(t);
  put(root, 'config/verify-targets.json', { ...config, targets: [...config.targets, config.targets[0], { name: 'bad', directory: '../outside', scripts: ['test'] }] });
  const errors = inspectWorkspace(root).errors;
  assert.ok(errors.some(error => error.includes('Duplicate target')));
  assert.ok(errors.some(error => error.includes('Invalid target')));
});

test('real subprocess success runs every declared synthetic command in order', t => {
  const root = fixture(t);
  const report = runVerification({ root, execute: subprocessExecutor(root), output: quiet });
  const expected = [['--version'], ...config.targets.flatMap(target => target.scripts.map(script => ['--dir', target.directory, 'run', script]))];
  assert.equal(report.status, 'passed');
  assert.deepEqual(report.commands.map(command => command.command.slice(1)), expected);
  const actual = readFileSync(path.join(root, 'invocations.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(actual, expected);
  assert.equal(report.commands.length, 17);
});

test('real subprocess failure preserves exit code and stops later commands', t => {
  const root = fixture(t);
  const report = runVerification({ root, execute: subprocessExecutor(root, { directory: 'packages/protocol', script: 'test' }), output: quiet });
  assert.equal(report.status, 'failed');
  assert.equal(report.commands.at(-1).step, 'test');
  assert.equal(report.commands.at(-1).exitCode, 7);
  assert.equal(report.commands.length, 4);
  assert.ok(!report.commands.some(command => command.target === '@webrtc/client'));
});

test('timeout/spawn errors cannot produce a passing result', t => {
  const root = fixture(t);
  const error = new Error('Synthetic timeout');
  error.code = 'ETIMEDOUT';
  const report = runVerification({ root, execute: () => ({ status: null, signal: 'SIGTERM', error }), output: quiet });
  assert.equal(report.status, 'failed');
  assert.equal(report.commands.length, 1);
  assert.equal(report.commands[0].signal, 'SIGTERM');
  assert.ok(report.errors.some(message => message.includes('Synthetic timeout')));
});
