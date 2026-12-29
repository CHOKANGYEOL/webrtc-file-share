#!/usr/bin/env node
// Dependency-free verification gate. It is not an agent or an auto-repair loop.
// Review test meaning separately: file/command checks cannot prove test quality.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEFAULT_ROOT = fileURLToPath(new URL('../', import.meta.url));
const EXACT_PNPM = /^pnpm@(\d+\.\d+\.\d+)(?:\+sha(?:224|256|384|512)\.[A-Za-z0-9+/=]+)?$/;
const EXACT_NODE = /^v?(\d+\.\d+\.\d+)$/;
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const EXCLUDED_DIRECTORIES = new Set(['node_modules', '.git', '.expo', 'dist', 'build', 'coverage', '.artifacts']);
const BYPASS = /--(?:if-present|passWithNoTests|pass-with-no-tests|allow-no-tests|no-frozen-lockfile)\b|\|\|\s*(?:true\b|exit\s+0\b)|;\s*exit\s+0\b/;
const PLACEHOLDER = /^\s*(?:echo\b|printf\b|true\s*$|exit\s+0\b|node\s+-(?:e|p)\b)/;
const INTROSPECTION = /(?:^|\s)(?:--(?:help|version|listTests|list-tests|showConfig|show-config|print-config|list|dry-run)|-[hvV])(?:$|[\s=])/;
const TEST_RUNNER = /(?:^|\s)(vitest\s+run\b|jest(?=\s|$))/;

function readText(filename, errors) {
  try {
    if (!statSync(filename).isFile()) throw new Error('not a regular file');
    const content = readFileSync(filename, 'utf8').replace(/^\uFEFF/, '');
    if (!content.trim()) throw new Error('empty file');
    return content;
  } catch (error) {
    errors.push(`${filename}: ${error.code ?? error.message}`);
    return null;
  }
}

function readJson(filename, errors) {
  const text = readText(filename, errors);
  if (text === null) return null;
  try { return JSON.parse(text); }
  catch (error) { errors.push(`${filename}: invalid JSON (${error.message})`); return null; }
}

function testFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory() && !EXCLUDED_DIRECTORIES.has(entry.name)) files.push(...testFiles(filename));
    else if (entry.isFile() && TEST_FILE.test(entry.name) && readFileSync(filename, 'utf8').trim()) files.push(filename);
  }
  return files;
}

function escapeRegex(text) { return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

export function inspectWorkspace(root, nodeVersion = process.versions.node) {
  const errors = [];
  const rootManifest = readJson(path.join(root, 'package.json'), errors);
  const pnpmMatch = EXACT_PNPM.exec(rootManifest?.packageManager ?? '');
  if (!pnpmMatch) errors.push('package.json: set packageManager to an exact, verified pnpm@X.Y.Z during bootstrap.');

  const nodeFile = readText(path.join(root, '.node-version'), errors);
  const nodeMatch = EXACT_NODE.exec(nodeFile?.trim() ?? '');
  if (!nodeMatch) errors.push('.node-version: an exact Node X.Y.Z version is required.');
  else if (nodeMatch[1] !== nodeVersion) errors.push(`Node mismatch: expected ${nodeMatch[1]}, running ${nodeVersion}.`);

  const workspace = readText(path.join(root, 'pnpm-workspace.yaml'), errors);
  if (workspace !== null && !/^packages:\s*$/m.test(workspace)) errors.push('pnpm-workspace.yaml: packages mapping is required.');
  const lockfile = readText(path.join(root, 'pnpm-lock.yaml'), errors);
  if (lockfile !== null && !/^lockfileVersion:\s*['"]?\d/m.test(lockfile)) errors.push('pnpm-lock.yaml: lockfileVersion is missing.');

  const config = readJson(path.join(root, 'config/verify-targets.json'), errors);
  if (config?.schemaVersion !== 1 || !Array.isArray(config?.targets) || config.targets.length === 0) {
    errors.push('config/verify-targets.json: schemaVersion 1 and nonempty targets are required.');
    return { errors, targets: [], pnpmVersion: pnpmMatch?.[1], timeoutMs: 180000 };
  }
  const timeoutMs = config.commandTimeoutMs;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 600000) errors.push('commandTimeoutMs must be between 1000 and 600000.');
  const seenNames = new Set();
  const seenDirectories = new Set();
  const targets = [];
  for (const target of config.targets) {
    if (typeof target?.name !== 'string' || !target.name || typeof target.directory !== 'string' ||
        !/^(?:apps|packages)\/[a-z0-9][a-z0-9-]*$/.test(target.directory) ||
        !Array.isArray(target.scripts) || target.scripts.length === 0 ||
        target.scripts.some(script => typeof script !== 'string' || !/^[a-z][a-z0-9:-]*$/.test(script))) {
      errors.push('Invalid target: use a named apps/<name> or packages/<name> directory and explicit scripts.');
      continue;
    }
    if (seenNames.has(target.name) || seenDirectories.has(target.directory)) errors.push(`Duplicate target: ${target.name}.`);
    seenNames.add(target.name); seenDirectories.add(target.directory);
    const expectedBuild = target.directory === 'apps/client' ? 'build:web' : 'build';
    for (const required of ['lint', 'typecheck', 'test', expectedBuild]) {
      if (!target.scripts.includes(required)) errors.push(`${target.name}: target config omits required ${required}.`);
    }
    const directory = path.resolve(root, target.directory);
    const manifest = readJson(path.join(directory, 'package.json'), errors);
    if (!manifest) continue;
    const realDirectory = realpathSync(directory);
    if (!realDirectory.startsWith(`${realpathSync(root)}${path.sep}`)) {
      errors.push(`${target.directory}: resolves outside workspace.`); continue;
    }
    if (manifest.name !== target.name) errors.push(`${target.directory}: expected package name ${target.name}.`);
    let testRunner;
    for (const script of target.scripts) {
      const command = manifest.scripts?.[script];
      if (typeof command !== 'string' || !command.trim()) { errors.push(`${target.name}: missing script ${script}.`); continue; }
      if (BYPASS.test(command) || PLACEHOLDER.test(command)) errors.push(`${target.name} ${script}: placeholder or skip-success command is not allowed.`);
      if (INTROSPECTION.test(command)) errors.push(`${target.name} ${script}: help/version/list/config/dry-run options do not perform required validation.`);
      if (script === 'lint' && /--fix\b/.test(command)) errors.push(`${target.name}: lint must check without --fix.`);
      if (script === 'test') {
        testRunner = TEST_RUNNER.exec(command)?.[1];
        if (!testRunner || /--watch(?:All)?(?:\b|=)/.test(command)) {
          errors.push(`${target.name}: test must directly run Vitest run or Jest without watch mode.`);
        }
      }
    }
    try {
      if (testFiles(directory).length === 0) errors.push(`${target.name}: no nonempty .test/.spec test files found.`);
    } catch (error) { errors.push(`${target.name}: test discovery failed (${error.message}).`); }
    if (lockfile !== null && !new RegExp(`^  ['"]?${escapeRegex(target.directory)}['"]?:\\s*$`, 'm').test(lockfile)) {
      errors.push(`pnpm-lock.yaml: importer ${target.directory} is missing; regenerate through pnpm install.`);
    }
    targets.push({ ...target, testRunner });
  }
  // Four packages are the explicit initial architecture. Add future packages
  // through a reviewed target change; do not silently remove required checks.
  for (const directory of ['packages/protocol', 'packages/transfer-core', 'apps/api', 'apps/client']) {
    if (!seenDirectories.has(directory)) errors.push(`config/verify-targets.json: required target ${directory} is missing.`);
  }
  return { errors, targets, pnpmVersion: pnpmMatch?.[1], timeoutMs };
}

export function defaultExecutor(args, { cwd, timeoutMs }) {
  // A JS pnpm entry avoids .cmd/shell quoting on Windows. New standalone pnpm
  // distributions use their executable directly. Never join args into a shell.
  const npmExecPath = process.env.npm_execpath;
  const pnpmEntry = npmExecPath && /(?:^|[\\/])pnpm(?:\.(?:cjs|mjs|js|exe))?$/i.test(npmExecPath) ? npmExecPath : null;
  if (!pnpmEntry) {
    return { status: null, signal: null, stdout: '', stderr: '', error: new Error(
      'Run `pnpm verify:preflight` or `pnpm verify` from the workspace root. Direct node invocation requires a pnpm npm_execpath',
    ) };
  }
  const isJsEntry = /\.[cm]?js$/i.test(pnpmEntry);
  const command = isJsEntry ? process.execPath : pnpmEntry;
  const commandArgs = isJsEntry ? [pnpmEntry, ...args] : args;
  return spawnSync(command, commandArgs, {
    cwd, encoding: 'utf8', shell: false, timeout: timeoutMs,
    maxBuffer: 10 * 1024 * 1024, env: { ...process.env, CI: 'true' },
  });
}

// Both pinned runners expose Jest-style totals and per-file assertion results.
// A zero exit code alone also covers runs in which every test was skipped.
function checkedTestCount(filename, started) {
  const data = JSON.parse(readFileSync(filename, 'utf8'));
  if (!Number.isFinite(data?.startTime) || data.startTime < started || data.startTime > Date.now()) {
    throw new Error('missing or stale test startTime');
  }
  const { numTotalTests: total, numPassedTests: passed, testResults } = data;
  if (data.success !== true || data.wasInterrupted || !Number.isSafeInteger(total) || total < 1 ||
      passed !== total || data.numFailedTests !== 0 || data.numPendingTests !== 0 || data.numTodoTests !== 0 ||
      data.numPendingTestSuites !== 0 || data.numFailedTestSuites !== 0) {
    throw new Error(`expected all tests to pass without skips or todos (passed=${passed}, total=${total}, pending=${data.numPendingTests}, todo=${data.numTodoTests})`);
  }
  if (!Array.isArray(testResults) || !testResults.every(suite =>
    suite?.status === 'passed' && Array.isArray(suite.assertionResults) &&
    suite.assertionResults.length > 0 && suite.assertionResults.every(item => item?.status === 'passed')
  ) || testResults.reduce((sum, suite) => sum + suite.assertionResults.length, 0) !== total) {
    throw new Error('incomplete or inconsistent test results');
  }
  return passed;
}

export function runVerification({ root = DEFAULT_ROOT, preflight = false, execute = defaultExecutor, output = process.stdout } = {}) {
  root = path.resolve(root);
  const reportDirectory = path.join(root, '.artifacts', 'validation');
  mkdirSync(reportDirectory, { recursive: true });
  // Invalidate any earlier full result even if this run stops before package checks.
  rmSync(path.join(reportDirectory, 'full.json'), { force: true });
  const startedAt = new Date().toISOString();
  const inspection = inspectWorkspace(root);
  const report = {
    schemaVersion: 1, startedAt, finishedAt: null, mode: preflight ? 'preflight' : 'full',
    status: 'failed', errors: [...inspection.errors], commands: [],
    notice: 'Command results only; no claim of device, WebRTC, or test-meaning verification.',
  };
  function run(target, step, args, testRunner) {
    const started = Date.now();
    const testDir = testRunner && mkdtempSync(path.join(tmpdir(), 'webrtc-test-'));
    const resultFile = testDir && path.join(testDir, 'results.json');
    if (resultFile) {
      const flags = testRunner === 'jest' ? ['--json'] : ['--reporter=default', '--reporter=json'];
      args.push(...flags, `--outputFile=${resultFile}`);
    }
    output.write(`\n[verify] ${target} ${step}: pnpm ${args.join(' ')}\n`);
    let result;
    let passedTests = null;
    try {
      result = execute(args, { cwd: root, timeoutMs: inspection.timeoutMs });
      if (resultFile && result.status === 0 && !result.signal && !result.error) {
        passedTests = checkedTestCount(resultFile, started);
      }
    } catch (error) {
      result = { status: null, ...result, error };
    } finally {
      if (testDir) rmSync(testDir, { recursive: true, force: true });
    }
    if (result.stdout) output.write(String(result.stdout));
    if (result.stderr) output.write(String(result.stderr));
    const failed = result.status !== 0 || Boolean(result.error) || Boolean(result.signal);
    report.commands.push({ target, step, command: ['pnpm', ...args], exitCode: result.status ?? null,
      signal: result.signal ?? null, error: result.error?.message ?? null, passedTests, durationMs: Date.now() - started });
    if (failed) report.errors.push(`${target} ${step} failed${result.error ? `: ${result.error.message}` : ''}.`);
    return failed ? null : String(result.stdout ?? '').trim();
  }
  if (report.errors.length === 0) {
    const installedVersion = run('workspace', 'pnpm-version', ['--version']);
    if (installedVersion !== null && installedVersion !== inspection.pnpmVersion) {
      report.errors.push(`pnpm mismatch: packageManager requires ${inspection.pnpmVersion}, running ${installedVersion}.`);
    }
  }
  if (!preflight && report.errors.length === 0) {
    outer: for (const target of inspection.targets) {
      for (const script of target.scripts) {
        const testRunner = script === 'test' ? target.testRunner : undefined;
        if (run(target.name, script, ['--dir', target.directory, 'run', script], testRunner) === null) break outer;
      }
    }
  }
  report.status = report.errors.length === 0 ? 'passed' : 'failed';
  report.finishedAt = new Date().toISOString();
  const reportFile = `${report.mode}.json`;
  writeFileSync(path.join(reportDirectory, reportFile), `${JSON.stringify(report, null, 2)}\n`);
  for (const error of report.errors) output.write(`[verify] ERROR: ${error}\n`);
  output.write(`[verify] ${report.mode}: ${report.status.toUpperCase()} (${report.commands.length} commands); .artifacts/validation/${reportFile}\n`);
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== '--preflight') || args.length > 1) {
    process.stderr.write('Usage: pnpm verify:preflight | pnpm verify\n'); process.exitCode = 2;
  } else {
    try { process.exitCode = runVerification({ preflight: args.includes('--preflight') }).status === 'passed' ? 0 : 1; }
    catch (error) { process.stderr.write(`[verify] Unable to complete verification: ${error.message}\n`); process.exitCode = 1; }
  }
}
