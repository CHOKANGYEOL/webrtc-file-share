import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

it.each([
  [undefined, '127.0.0.1'],
  ['  ', '127.0.0.1'],
  ['0.0.0.0', '0.0.0.0'],
] as const)('binds the API to the expected address for API_HOST=%p', async (host, expected) => {
  const env: NodeJS.ProcessEnv = { ...process.env, PORT: '3210' };
  if (host === undefined) delete env.API_HOST;
  else env.API_HOST = host;
  const previous = jest.replaceProperty(process, 'env', env);
  const listen = jest.fn();
  try {
    jest.isolateModules(() => {
      jest.doMock('../src/app', () => ({ createApp: async () => ({ listen }) }));
      jest.requireActual('../src/main');
    });
    await Promise.resolve();
    expect(listen).toHaveBeenCalledWith(3210, expected);
  } finally {
    jest.dontMock('../src/app');
    previous.restore();
  }
});

it('loads the optional API .env at startup without overriding inherited variables', () => {
  const manifest = JSON.parse(readFileSync(join(__dirname, '../package.json'), 'utf8'));
  expect(manifest.scripts.dev).toMatch(/&& pnpm run start$/);
  const [node, ...args] = manifest.scripts.start.split(' ');
  expect(node).toBe('node');
  expect(args.pop()).toBe('dist/main.js');

  // Probe the declared Node flags in isolation, without reading the developer's .env.
  const cwd = mkdtempSync(join(tmpdir(), 'webrtc-api-'));
  const env = { ...process.env };
  delete env.PORT;
  delete env.CLIENT_ORIGINS;
  const probe = () => execFileSync(process.execPath, [
    ...args, '-p', 'JSON.stringify([process.env.PORT, process.env.CLIENT_ORIGINS])',
  ], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  try {
    expect(probe()).toBe('[null,null]');
    writeFileSync(join(cwd, '.env'), 'PORT=3210\nCLIENT_ORIGINS=http://localhost:6543\n');
    expect(probe()).toBe('["3210","http://localhost:6543"]');
    env.PORT = '4321';
    env.CLIENT_ORIGINS = 'http://localhost:6544';
    expect(probe()).toBe('["4321","http://localhost:6544"]');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
