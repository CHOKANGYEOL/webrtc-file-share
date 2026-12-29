// These are tests of the verification runner only. Synthetic workspace files
// and fake pnpm commands below do not constitute Expo/Nest/WebRTC validation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
        script === 'lint' ? 'eslint .' : script === 'test' ? (target.directory.startsWith('apps/') ? 'jest' : 'vitest run') :
          script === 'build:web' ? 'expo export --platform web' : 'tsc --noEmit',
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

function testResults(statuses) {
  const count = status => statuses.filter(item => item === status).length;
  return {
    startTime: Date.now(), success: true, numPendingTestSuites: 0, numFailedTestSuites: 0,
    numTotalTests: statuses.length, numPassedTests: count('passed'), numFailedTests: count('failed'),
    numPendingTests: count('pending') + count('skipped'), numTodoTests: count('todo'),
    testResults: [{ status: 'passed', assertionResults: statuses.map(status => ({ status })) }],
  };
}

function subprocessExecutor(root, failAt = null) {
  put(root, 'fake-pnpm.mjs', `
    import { appendFileSync, writeFileSync } from 'node:fs';
    const args = process.argv.slice(2);
    appendFileSync('invocations.jsonl', JSON.stringify(args) + '\\n');
    if (args.length === 1 && args[0] === '--version') {
      process.stdout.write(${JSON.stringify(syntheticPnpmVersion)} + '\\n');
    } else {
      const expected = args[0] === '--dir' && args[2] === 'run';
      if (!expected) process.exit(41);
      const failAt = ${JSON.stringify(failAt)};
      if (failAt && args[1] === failAt.directory && args[3] === failAt.script) {
        process.stderr.write('Synthetic command failure\\n'); process.exit(7);
      }
      if (args[3] === 'test') {
        const result = ${JSON.stringify(testResults(['passed']))};
        result.startTime = Date.now();
        writeFileSync(args.at(-1).slice('--outputFile='.length), JSON.stringify(result));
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
  put(root, '.artifacts/validation/full.json', { mode: 'full', status: 'passed' });
  const report = runVerification({ root, preflight: true, execute: versionOnly, output: quiet });
  assert.equal(report.status, 'passed');
  assert.equal(report.commands.length, 1);
  assert.equal(report.mode, 'preflight');
  assert.deepEqual(JSON.parse(readFileSync(path.join(root, '.artifacts/validation/preflight.json'), 'utf8')), report);
  assert.equal(existsSync(path.join(root, '.artifacts/validation/full.json')), false);
});

test('unscaffolded workspace fails without running any command', t => {
  const root = fixture(t);
  rmSync(path.join(root, 'apps/client'), { recursive: true });
  let commands = 0;
  const report = runVerification({ root, execute() { commands++; }, output: quiet });
  assert.equal(report.status, 'failed');
  assert.ok(report.errors.some(error => error.includes('apps/client/package.json')));
  assert.equal(commands, 0);
  assert.equal(JSON.parse(readFileSync(path.join(root, '.artifacts/validation/full.json'), 'utf8')).status, 'failed');
});

test('direct invocation without a pnpm entry fails with the supported command after inspection', t => {
  const root = fixture(t);
  put(root, 'scripts/verify.mjs', readFileSync(new URL('./verify.mjs', import.meta.url), 'utf8'));
  const env = { ...process.env };
  delete env.npm_execpath;
  const invoke = () => spawnSync(process.execPath, ['scripts/verify.mjs', '--preflight'], { cwd: root, env, encoding: 'utf8' });
  const direct = invoke();
  assert.equal(direct.status, 1);
  assert.match(direct.stdout, /pnpm verify:preflight/);
  rmSync(path.join(root, 'pnpm-lock.yaml'));
  const missing = invoke();
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /pnpm-lock.yaml: ENOENT/);
  assert.match(missing.stdout, /FAILED \(0 commands\)/);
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
  assert.equal(report.status, 'passed');
  const files = report.commands.filter(command => command.step === 'test').map(command => {
    assert.equal(command.passedTests, 1);
    assert.match(command.command.at(-1), /^--outputFile=.+/);
    return command.command.at(-1);
  });
  assert.equal(new Set(files).size, 4);
  const expected = [['--version'], ...config.targets.flatMap((target, index) => target.scripts.map(script => {
    const args = ['--dir', target.directory, 'run', script];
    if (script === 'test') {
      const flags = target.directory.startsWith('apps/') ? ['--json'] : ['--reporter=default', '--reporter=json'];
      args.push(...flags, files[index]);
    }
    return args;
  }))];
  assert.deepEqual(report.commands.map(command => command.command.slice(1)), expected);
  const actual = readFileSync(path.join(root, 'invocations.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(actual, expected);
  assert.equal(report.commands.length, 17);
  assert.deepEqual(JSON.parse(readFileSync(path.join(root, '.artifacts/validation/full.json'), 'utf8')), report);
});

// Simulate a runner returning zero even when the JSON cannot establish a pass.
function runWithResults(root, makeResult) {
  return runVerification({ root, output: quiet, execute(args) {
    if (args[0] === '--version') return versionOnly(args);
    if (args[3] === 'test') {
      const file = args.at(-1).slice('--outputFile='.length);
      const data = makeResult(file);
      if (data !== undefined) writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data));
    }
    return { status: 0 };
  } });
}

for (const [label, makeResult, reason] of [
  ['all skipped', () => testResults(['skipped']), /pending=1/],
  ['partial skip', () => testResults(['passed', 'pending']), /pending=1/],
  ['todo', () => testResults(['passed', 'todo']), /todo=1/],
  ['zero tests', () => testResults([]), /total=0/],
  ['failed assertion', () => testResults(['failed']), /passed=0/],
  ['missing JSON', () => undefined, /ENOENT/],
  ['invalid JSON', () => '{', /JSON/],
  ['stale JSON copied to new path', () => ({ ...testResults(['passed']), startTime: 1 }), /stale/],
  ['inconsistent totals', () => ({ ...testResults(['passed']), numPassedTests: 2, numTotalTests: 2 }), /inconsistent/],
  ['hidden skip', () => ({ ...testResults(['passed']), testResults: testResults(['pending']).testResults }), /inconsistent/],
]) {
  test(`test gate stops on ${label} even with exit code zero`, t => {
    const report = runWithResults(fixture(t), makeResult);
    assert.equal(report.status, 'failed');
    assert.equal(report.commands.length, 4);
    assert.equal(report.commands.at(-1).exitCode, 0);
    assert.match(report.errors[0], reason);
  });
}

test('a later run cannot reuse an earlier passing file', t => {
  const root = fixture(t);
  const paths = [];
  const first = runWithResults(root, file => { paths.push(file); return testResults(['passed']); });
  assert.equal(first.status, 'passed');
  assert.ok(paths.every(file => !existsSync(file)));
  const next = runWithResults(root, file => { paths.push(file); });
  assert.equal(next.status, 'failed');
  assert.match(next.errors[0], /ENOENT/);
  assert.equal(new Set(paths).size, 5);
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
