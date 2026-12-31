import { pendingSaf } from '../src/file-io/safCleanup';
import { File, type Directory } from 'expo-file-system';
import { Platform } from 'react-native';
import { createWorkspace } from '../src/file-io/platform.native';
import { createSha256 } from '../src/file-io/hash';

const mockOpen = jest.fn();
const mockDelete = jest.fn();
const mockShare = jest.fn();
const mockCopy = jest.fn();
const mockPick = jest.fn();
const mockFiles = new Map<string, Uint8Array>();

jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  FileMode: { WriteOnly: 'w', ReadOnly: 'r', ReadWrite: 'rw' },
  Directory: class {
    static pickDirectoryAsync(): Promise<Directory> { return mockPick(); }
    exists = true;
    uri: string;
    constructor(root: string, name: string) { this.uri = root + '/' + name; }
    create() {}
    delete() { mockDelete(this.uri); this.exists = false; }
  },
  File: class {
    uri: string;
    name: string;
    constructor(directory: { uri: string }, name: string) {
      this.name = name;
      this.uri = directory.uri + '/' + name;
    }
    create() {}
    get size() { return mockFiles.get(this.uri)?.length; }
    get exists() { return mockFiles.has(this.uri); }
    open(mode: string) { return mockOpen(this.uri, mode); }
    copy(target: unknown) { return mockCopy(this, target); }
    delete() { mockDelete(this.uri); mockFiles.delete(this.uri); }
  },
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: async () => true,
  shareAsync: (uri: string) => mockShare(uri),
}));

const bytes = Uint8Array.of(8, 9, 10, 11);
const hash = createSha256();
hash.update(bytes);
const expected = { size: 4, chunkBytes: 3, resultHash: hash.finish() };

function fileHandle(data: Uint8Array = bytes) {
  const handle = {
    size: data.length,
    offset: 0,
    readBytes: jest.fn(async (length: number): Promise<Uint8Array<ArrayBuffer>> => {
      const start = handle.offset;
      handle.offset += length;
      return data.slice(start, handle.offset);
    }),
    writeBytes: jest.fn(async (chunk: Uint8Array) => { handle.offset += chunk.length; }),
    close: jest.fn(),
  };
  return handle;
}

beforeEach(() => {
  jest.resetAllMocks();
  mockFiles.clear();
  mockOpen.mockImplementation((uri: string) => fileHandle(mockFiles.get(uri)));
});
afterEach(() => jest.restoreAllMocks());

it('seeks for every read and write and closes both native handles before deleting the cache', async () => {
  const workspace = await createWorkspace();
  const input = fileHandle();
  const output = fileHandle();
  mockOpen.mockReturnValueOnce(input).mockReturnValueOnce(output);
  const reader = await workspace.source.openSource();
  expect(await reader.readAt(2, 2)).toEqual(Uint8Array.of(10, 11));
  expect(await reader.readAt(0, 1)).toEqual(Uint8Array.of(8));
  await reader.close();
  const sink = await workspace.result.openSink(4);
  await sink.writeAt(0, bytes.subarray(0, 3));
  output.offset = 0;
  await sink.writeAt(3, bytes.subarray(3));
  expect(output.offset).toBe(4);
  expect(output.writeBytes).toHaveBeenLastCalledWith(Uint8Array.of(11));
  await sink.commit();
  expect(input.close).toHaveBeenCalledTimes(1);
  expect(output.close).toHaveBeenCalledTimes(1);
  await workspace.dispose();
  expect(mockDelete.mock.calls).toEqual([[mockOpen.mock.calls[0]![0].split('/source.bin')[0]]]);
});

it('rejects a full-length native array when the cursor only advanced one byte', async () => {
  const workspace = await createWorkspace();
  const handle = fileHandle();
  handle.readBytes.mockImplementationOnce(async () => {
    handle.offset += 1;
    return Uint8Array.of(9, 0, 0);
  });
  mockOpen.mockReturnValueOnce(handle);
  const reader = await workspace.source.openSource();
  await expect(reader.readAt(1, 3)).rejects.toThrow('Short read');
  await reader.close();
  expect(handle.close).toHaveBeenCalledTimes(1);
  await workspace.dispose();
});

it('rejects a resolved partial write and releases the failed handle on abort', async () => {
  const workspace = await createWorkspace();
  const handle = fileHandle();
  handle.writeBytes.mockImplementationOnce(async () => { handle.offset = 3; });
  mockOpen.mockReturnValueOnce(handle);
  const sink = await workspace.result.openSink(4);
  await expect(sink.writeAt(0, bytes)).rejects.toThrow('Short write');
  await expect(sink.commit()).rejects.toThrow('closed');
  await sink.abort();
  expect(handle.close).toHaveBeenCalledTimes(1);
  await workspace.dispose();
});

it('closes the native handle if reading its size fails', async () => {
  const workspace = await createWorkspace();
  const handle = { ...fileHandle(), size: null };
  mockOpen.mockReturnValueOnce(handle);
  await expect(workspace.result.openSource()).rejects.toThrow('File size unavailable');
  expect(handle.close).toHaveBeenCalledTimes(1);
  await workspace.dispose();
});

type TestFile = { name: string; uri: string };

function stageCopy(data: Uint8Array) {
  mockCopy.mockImplementationOnce(async (input: TestFile, snapshot: TestFile) => {
    mockFiles.set(snapshot.uri, data.slice());
    // The result path can change while the separately owned copy is being verified.
    mockFiles.set(input.uri, Uint8Array.of(0, 0, 0, 0));
  });
}

it.each(['ios', 'android'] as const)('blocks a same-size change before %s handoff', async os => {
  jest.replaceProperty(Platform, 'OS', os);
  const workspace = await createWorkspace();
  stageCopy(Uint8Array.of(8, 9, 10, 0));
  await expect(workspace.exportResult(expected)).rejects.toThrow('Export SHA-256 mismatch');
  expect(mockPick).not.toHaveBeenCalled();
  expect(mockShare).not.toHaveBeenCalled();
  expect(mockCopy).toHaveBeenCalledTimes(1);
  expect(mockDelete).toHaveBeenCalledWith(mockOpen.mock.calls[0]![0]);
  await workspace.dispose();
});

it('hands iOS only the verified private copy and retains it until dismissal', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  const workspace = await createWorkspace();
  stageCopy(bytes);
  mockShare.mockImplementationOnce(async (uri: string) => {
    expect(uri).toBe(mockOpen.mock.calls[0]![0]);
    expect(uri).not.toBe(mockCopy.mock.calls[0]![0].uri);
    expect(mockFiles.get(uri)).toEqual(bytes);
  });
  await expect(workspace.exportResult(expected)).resolves.toBe('share-sheet-closed');
  expect(mockShare).toHaveBeenCalledTimes(1);
  expect(mockFiles.has(mockShare.mock.calls[0]![0])).toBe(false);
  await workspace.dispose();
});

it('removes the private copy after picker cancellation without touching the result', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const workspace = await createWorkspace();
  stageCopy(bytes);
  mockPick.mockRejectedValueOnce(new Error('cancelled'));
  await expect(workspace.exportResult(expected)).rejects.toThrow('cancelled');
  expect(mockDelete.mock.calls).toEqual([[mockOpen.mock.calls[0]![0]]]);
  await workspace.dispose();
});

function androidTree() {
  jest.replaceProperty(Platform, 'OS', 'android');
  const documents: File[] = [];
  const tree = {
    uri: 'content://export', exists: true, delete: jest.fn(),
    list: jest.fn(() => documents.filter(file => file.exists)),
    createFile: jest.fn((name: string): File => {
      const output = new File(tree as unknown as Directory, name);
      documents.push(output);
      mockFiles.set(output.uri, new Uint8Array());
      return output;
    }),
  };
  mockPick.mockResolvedValue(tree);
  const write = jest.fn();
  mockOpen.mockImplementation((uri: string, mode: string) => {
    const handle = fileHandle(mockFiles.get(uri));
    if (mode === 'w') {
      handle.writeBytes.mockImplementation(async chunk => {
        await write(chunk);
        mockFiles.set(uri, Uint8Array.of(...mockFiles.get(uri)!, ...chunk));
        handle.offset += chunk.length;
      });
    }
    return handle;
  });
  return { tree, documents, write };
}

it.each([true, false])('reads the Android destination back before reporting success (corruption %s)', async corrupt => {
  const { tree, documents, write } = androidTree();
  const workspace = await createWorkspace();
  stageCopy(bytes);
  if (corrupt) write.mockImplementationOnce((chunk: Uint8Array) => { chunk[2] = 1; });
  const exported = workspace.exportResult(expected);
  if (corrupt) {
    await expect(exported).rejects.toThrow('Export SHA-256 mismatch');
    expect(pendingSaf()).toHaveLength(1);
    const item = pendingSaf()[0]!;
    await expect(item.retry()).rejects.toThrow('남아');
    mockFiles.delete(documents[0]!.uri);
    await item.retry();
  } else {
    await expect(exported).resolves.toBe('saved');
    expect(mockFiles.get(documents[0]!.uri)).toEqual(bytes);
  }
  expect(mockOpen.mock.calls[1]![0]).toBe(mockOpen.mock.calls[0]![0]);
  expect(mockOpen.mock.calls.slice(2)).toEqual([[documents[0]!.uri, 'w'], [documents[0]!.uri, 'r']]);
  expect(documents[0]!.uri).toMatch(/^content:\/\/export\//);
  expect(tree.delete).not.toHaveBeenCalled();
  expect(mockDelete.mock.calls).toEqual([[mockOpen.mock.calls[0]![0]]]);
  expect(pendingSaf()).toHaveLength(0);
  await workspace.dispose();
});

it('bounds failed writes across workspaces and rechecks only the selected document after permission recovery', async () => {
  const { tree, documents, write } = androidTree();
  write.mockRejectedValue(new Error('copy denied'));
  for (let i = 0; i < 4; i++) {
    const workspace = await createWorkspace();
    stageCopy(bytes);
    await expect(workspace.exportResult(expected)).rejects.toThrow(i < 2 ? 'copy denied' : 'SAF 정리');
    await workspace.dispose();
  }
  expect(documents).toHaveLength(2);
  expect(pendingSaf().map(item => item.name)).toEqual(documents.map(file => file.name));
  const [one, two] = pendingSaf();
  mockPick.mockResolvedValueOnce({ ...tree, uri: 'content://other' });
  await expect(one!.retry()).rejects.toThrow('같은 폴더');
  tree.exists = false;
  mockFiles.delete(documents[0]!.uri);
  await expect(one!.retry()).rejects.toThrow('권한');
  tree.exists = true;
  tree.list.mockImplementationOnce(() => { throw new Error('denied'); });
  await expect(one!.retry()).rejects.toThrow('denied');
  expect(pendingSaf()).toHaveLength(2);
  await one!.retry();
  expect(pendingSaf()).toEqual([two]);
  await expect(two!.retry()).rejects.toThrow('남아');
  const fresh = await createWorkspace();
  stageCopy(bytes);
  write.mockResolvedValue(undefined);
  await expect(fresh.exportResult(expected)).resolves.toBe('saved');
  mockFiles.delete(documents[1]!.uri);
  await two!.retry();
  expect(mockFiles.get(documents[2]!.uri)).toEqual(bytes);
  expect(pendingSaf()).toHaveLength(0);
  await fresh.dispose();
});

it('never deletes a replaced URI, a user file or a concurrent addition after listing', async () => {
  const { tree, documents, write } = androidTree();
  const workspace = await createWorkspace();
  stageCopy(bytes);
  write.mockRejectedValueOnce(new Error('partial'));
  await expect(workspace.exportResult(expected)).rejects.toThrow('partial');
  const [item] = pendingSaf();
  const uri = documents[0]!.uri;
  mockFiles.set(uri, bytes);
  await expect(item!.retry()).rejects.toThrow('남아');
  mockFiles.delete(uri);
  const userFile = new File(tree as unknown as Directory, 'mine.txt');
  mockFiles.set(userFile.uri, bytes);
  const late = new File(tree as unknown as Directory, 'late.txt');
  tree.list.mockImplementationOnce(() => {
    mockFiles.set(late.uri, bytes);
    return [userFile];
  });
  await item!.retry();
  expect(mockFiles.get(userFile.uri)).toEqual(bytes);
  expect(mockFiles.get(late.uri)).toEqual(bytes);
  expect(tree.delete).not.toHaveBeenCalled();
  expect(mockDelete.mock.calls).toEqual([[mockOpen.mock.calls[0]![0]]]);
  await workspace.dispose();
});

it.each([true, false])('keeps snapshot cleanup separate and blocks a colliding copy (saved %s)', async saved => {
  const { documents } = androidTree();
  const workspace = await createWorkspace();
  stageCopy(bytes);
  mockDelete.mockImplementationOnce(() => { throw new Error('locked'); });
  if (saved) {
    await expect(workspace.exportResult(expected)).resolves.toBe('saved');
  } else {
    mockPick.mockRejectedValueOnce(new Error('cancelled'));
    await expect(workspace.exportResult(expected)).rejects.toThrow('cancelled');
  }
  await expect(workspace.exportResult(expected)).rejects.toThrow('임시 복사본');
  expect(mockCopy).toHaveBeenCalledTimes(1);
  expect(workspace.snapshotCleanup).toBeDefined();
  await workspace.snapshotCleanup!();
  expect(mockFiles.has(mockOpen.mock.calls[0]![0])).toBe(false);
  expect(workspace.snapshotCleanup).toBeUndefined();
  expect(documents).toHaveLength(saved ? 1 : 0);
  expect(mockPick).toHaveBeenCalledTimes(1);
  if (!saved) {
    stageCopy(bytes);
    await expect(workspace.exportResult(expected)).resolves.toBe('saved');
    expect(documents).toHaveLength(1);
  }
  await workspace.dispose();
});

it('checks an ambiguous create error and never assumes ownership from a matching name', async () => {
  const { tree } = androidTree();
  const workspace = await createWorkspace();
  stageCopy(bytes);
  tree.createFile.mockImplementationOnce(() => { throw new Error('lost response'); });
  await expect(workspace.exportResult(expected)).rejects.toThrow('lost response');
  const item = pendingSaf()[0]!;
  const other = new File(tree as unknown as Directory, item.name);
  tree.list.mockReturnValueOnce([other]);
  await expect(item.retry()).rejects.toThrow('남아');
  expect(tree.delete).not.toHaveBeenCalled();
  expect(mockDelete).not.toHaveBeenCalledWith(other.uri);
  await item.retry();
  expect(pendingSaf()).toHaveLength(0);
  await workspace.dispose();
});

it('aborts after picker return without creating a document after unmount', async () => {
  const { tree } = androidTree();
  const workspace = await createWorkspace();
  const controller = new AbortController();
  stageCopy(bytes);
  mockPick.mockImplementationOnce(async () => { controller.abort(); return tree; });
  await expect(workspace.exportResult({ ...expected, signal: controller.signal })).rejects.toThrow('cancelled');
  expect(tree.createFile).not.toHaveBeenCalled();
  expect(pendingSaf()).toHaveLength(0);
  expect(mockFiles.has(mockOpen.mock.calls[0]![0])).toBe(false);
  await workspace.dispose();
});

it('closes the writer on cancellation and keeps the partial output separate from a successful retry', async () => {
  const { documents, write } = androidTree();
  const workspace = await createWorkspace();
  const controller = new AbortController();
  stageCopy(bytes);
  write.mockImplementationOnce(() => controller.abort());
  await expect(workspace.exportResult({ ...expected, signal: controller.signal })).rejects.toThrow('cancelled');
  expect(mockOpen.mock.results[2]!.value.close).toHaveBeenCalledTimes(1);
  expect(mockFiles.get(documents[0]!.uri)).toEqual(bytes.slice(0, 3));
  const [item] = pendingSaf();
  stageCopy(bytes);
  await expect(workspace.exportResult(expected)).resolves.toBe('saved');
  expect(documents[1]!.uri).not.toBe(documents[0]!.uri);
  mockFiles.delete(documents[0]!.uri);
  await item!.retry();
  expect(mockFiles.get(documents[1]!.uri)).toEqual(bytes);
  expect(pendingSaf()).toHaveLength(0);
  await workspace.dispose();
});
