import { createWorkspace } from '../src/file-io/platform.web';
import { createSha256 } from '../src/file-io/hash';

const original = Uint8Array.of(1, 2, 3, 4);
const digest = createSha256();
digest.update(original);
const expected = { size: 4, chunkBytes: 3, resultHash: digest.finish() };

function installBrowser() {
  const saved = new Map<string, PropertyDescriptor | undefined>();
  function replace(key: string, value: unknown) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  const slice = jest.fn((start: number, end: number) => ({
    arrayBuffer: async () => original.slice(start, end).buffer,
  }));
  const file = { size: original.length, slice };
  const getFile = jest.fn(async () => file);
  const stream = { write: jest.fn(async () => {}), close: jest.fn(), abort: jest.fn() };
  const directory = {
    getFileHandle: jest.fn(async () => ({ getFile, createWritable: async () => stream })),
    removeEntry: jest.fn(),
  };
  const root = { getDirectoryHandle: jest.fn(async () => directory), removeEntry: jest.fn() };
  const link = { click: jest.fn(), remove: jest.fn(), href: '', download: '' };
  const urls = { createObjectURL: jest.fn(() => 'blob:test'), revokeObjectURL: jest.fn() };
  replace('isSecureContext', true);
  replace('navigator', { storage: { getDirectory: async () => root } });
  replace('crypto', { randomUUID: () => 'test-id' });
  replace('document', { createElement: () => link, body: { append: jest.fn() } });
  replace('URL', urls);
  return {
    root, directory, stream, file, getFile, slice, urls, link,
    restore() {
      for (const [key, descriptor] of saved) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else Reflect.deleteProperty(globalThis, key);
      }
    },
  };
}

let browser: ReturnType<typeof installBrowser>;
beforeEach(() => { browser = installBrowser(); });
afterEach(() => browser.restore());

it('uses actual OPFS positions, waits for close, and removes only its workspace', async () => {
  const workspace = await createWorkspace();
  const reader = await workspace.source.openSource();
  expect(await reader.readAt(2, 2)).toEqual(Uint8Array.of(3, 4));
  expect(browser.slice).toHaveBeenCalledWith(2, 4);
  await reader.close();
  const sink = await workspace.result.openSink(4);
  await sink.writeAt(0, original.subarray(0, 3));
  await sink.writeAt(3, original.subarray(3));
  expect(browser.stream.write).toHaveBeenLastCalledWith({ type: 'write', position: 3, data: Uint8Array.of(4) });
  const gate = Promise.withResolvers<void>();
  browser.stream.close.mockReturnValueOnce(gate.promise);
  const done = jest.fn();
  const commit = sink.commit().then(done);
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(browser.stream.close).toHaveBeenCalledTimes(1);
  expect(done).not.toHaveBeenCalled();
  gate.resolve();
  await commit;
  expect(done).toHaveBeenCalledTimes(1);
  await workspace.removeSource();
  expect(browser.directory.removeEntry).toHaveBeenCalledWith('source.bin');
  await workspace.dispose();
  expect(browser.root.removeEntry.mock.calls).toEqual([['s2-test-id', { recursive: true }]]);
});

it('aborts after an OPFS write failure and propagates a failed deletion', async () => {
  const workspace = await createWorkspace();
  const sink = await workspace.result.openSink(4);
  browser.stream.write.mockRejectedValueOnce(new Error('quota'));
  await expect(sink.writeAt(0, original)).rejects.toThrow('quota');
  await sink.abort();
  expect(browser.stream.abort).toHaveBeenCalledTimes(1);
  expect(browser.stream.close).not.toHaveBeenCalled();
  browser.root.removeEntry.mockRejectedValueOnce(new Error('denied'));
  await expect(workspace.dispose()).rejects.toThrow('denied');
  await workspace.dispose();
  expect(browser.root.removeEntry).toHaveBeenCalledTimes(2);
});

it('hashes the exact File passed to the object URL, including on repeated export', async () => {
  const workspace = await createWorkspace();
  await expect(workspace.exportResult(expected)).resolves.toBe('download-requested');
  expect(browser.getFile).toHaveBeenCalledTimes(1);
  expect(browser.urls.createObjectURL.mock.calls[0]).toEqual([browser.file]);
  expect(browser.slice.mock.calls).toEqual([[0, 3], [3, 4]]);
  expect(browser.link.click).toHaveBeenCalledTimes(1);
  browser.slice.mockImplementationOnce(() => ({ arrayBuffer: async () => Uint8Array.of(9, 2, 3).buffer }));
  await expect(workspace.exportResult(expected)).rejects.toThrow('Export SHA-256 mismatch');
  expect(browser.link.click).toHaveBeenCalledTimes(1);
  expect(browser.urls.createObjectURL).toHaveBeenCalledTimes(1);
  await workspace.dispose();
  expect(browser.urls.revokeObjectURL).toHaveBeenCalledWith('blob:test');
});
