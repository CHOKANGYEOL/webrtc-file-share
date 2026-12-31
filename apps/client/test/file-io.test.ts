import { runExperiment } from '../src/file-io/experiment';
import { checkedSink, checkedSource, MAX_CHUNK_BYTES, type ExperimentFile, type Workspace } from '../src/file-io/storage';

const CHUNK = 4096;
const oracles = [
  [0, 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
  [1, '6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d'],
  [4095, '45de2924756389e3ccab98bdaacbef8a81cdeb651b59f916a6d6385b4f7b999d'],
  [4096, 'd67c656e01756650d77717b0839985a056ec28ffe174601d690fc407a2ceffca'],
  [4097, 'a16560d668b843fb3be99ace41dbd18471f342bd3255a1d21204b35e43f74436'],
  [65537, 'd696399e9bc7b0eec410190191fa5da6933f19b1b538c13f80cfd5b2985e9acb'],
] as const;

function fakeWorkspace(fault?: 'partial' | 'quota' | 'permission' | 'commit' | 'corrupt' | 'short-read' | 'size') {
  const events: string[] = [];
  const written: number[] = [];
  let committedResult: Uint8Array | undefined;
  const handles = new Set<string>();
  function file(name: 'source' | 'result'): ExperimentFile {
    let saved: Uint8Array | undefined;
    return {
      async openSink(size) {
        const bytes = new Uint8Array(size);
        const writer = `${name}:writer`;
        handles.add(writer);
        return checkedSink(size, async (offset, data) => {
          if (name === 'result') {
            written.push(data.byteLength);
            if (fault === 'quota') throw new Error('QuotaExceededError');
            if (fault === 'partial' && offset > 0) {
              bytes.set(data.subarray(0, 1), offset);
              throw new Error('partial write');
            }
          }
          bytes.set(data, offset);
        }, () => {
          if (name === 'result' && fault === 'commit') throw new Error('commit failed');
          events.push(`${name}:commit`);
          handles.delete(writer);
          saved = bytes;
          if (name === 'result') {
            if (fault === 'corrupt' && bytes.length > 0) bytes[bytes.length - 1] = 0xff;
            if (fault === 'size') saved = bytes.slice(0, -1);
            committedResult = saved;
          }
        }, () => {
          events.push(`${name}:abort`);
          handles.delete(writer);
        });
      },
      async openSource() {
        if (name === 'source' && fault === 'permission') throw new Error('NotAllowedError');
        if (!saved) throw new Error('File must be committed before it can be opened');
        const bytes = saved;
        const reader = `${name}:reader`;
        handles.add(reader);
        events.push(`${name}:open`);
        return checkedSource(bytes.length, async (offset, length) =>
          bytes.slice(offset, offset + length - (fault === 'short-read' ? 1 : 0)), () => {
          events.push(`${name}:close`);
          handles.delete(reader);
        });
      },
    };
  }
  const workspace: Workspace = {
    source: file('source'),
    result: file('result'),
    removeSource: async () => { events.push('remove-source'); },
    exportResult: async () => 'saved',
    dispose: async () => {
      events.push('dispose');
      expect(handles.size).toBe(0);
      committedResult = undefined;
    },
  };
  return { workspace, events, written, bytes: () => committedResult };
}

it.each(oracles)('checks %i bytes against an independently generated SHA-256', async (size, expected) => {
  const fake = fakeWorkspace();
  const progress = jest.fn();
  const result = await runExperiment(async () => fake.workspace, size, CHUNK, progress);
  expect(result).toMatchObject({ sourceHash: expected, resultHash: expected, payloadLimitBytes: Math.min(size, CHUNK) });
  expect(fake.bytes()).toHaveLength(size);
  expect(fake.written).toEqual(Array.from({ length: Math.ceil(size / CHUNK) },
    (_, index) => Math.min(CHUNK, size - index * CHUNK)));
  expect(fake.events).toEqual([
    'source:commit', 'source:open', 'result:commit', 'source:close', 'result:open', 'result:close', 'remove-source',
  ]);
  expect(progress).toHaveBeenLastCalledWith({ stage: 'verify', offset: size, size });
  await result.workspace.dispose();
  expect(fake.bytes()).toBeUndefined();
});

it.each([1, 255, 4096, 16384])('produces the same hash with %i byte chunks', async chunk => {
  const fake = fakeWorkspace();
  const result = await runExperiment(async () => fake.workspace, 4097, chunk, () => {});
  expect(result.resultHash).toBe(oracles[4][1]);
  await result.workspace.dispose();
});

it.each([
  ['partial', 'partial write', ['result:abort', 'source:close', 'dispose']],
  ['quota', 'QuotaExceededError', ['result:abort', 'source:close', 'dispose']],
  ['permission', 'NotAllowedError', ['source:commit', 'dispose']],
  ['commit', 'commit failed', ['result:abort', 'source:close', 'dispose']],
  ['corrupt', 'SHA-256 mismatch', ['result:open', 'result:close', 'dispose']],
  ['short-read', 'Short read', ['result:abort', 'source:close', 'dispose']],
  ['size', 'Expected 4098 bytes, found 4097', ['result:open', 'result:close', 'dispose']],
] as const)('cleans up after %s', async (fault, message, lastEvents) => {
  const fake = fakeWorkspace(fault);
  await expect(runExperiment(async () => fake.workspace, CHUNK + 2, CHUNK, () => {})).rejects.toThrow(message);
  expect(fake.events.slice(-lastEvents.length)).toEqual(lastEvents);
  expect(fake.events).not.toContain('remove-source');
  expect(fake.bytes()).toBeUndefined();
});

it('preserves both the original storage error and a cleanup failure', async () => {
  const { workspace } = fakeWorkspace('quota');
  workspace.dispose = async () => { throw new Error('failed to delete directory'); };
  await expect(runExperiment(async () => workspace, 1, CHUNK, () => {})).rejects.toMatchObject({
    message: 'QuotaExceededError; cleanup failed: failed to delete directory',
    errors: [new Error('QuotaExceededError'), new Error('failed to delete directory')],
  });
});

it.each([[-1, CHUNK], [0, 0], [0, MAX_CHUNK_BYTES + 1], [NaN, CHUNK], [400, 0.5]])(
  'rejects invalid size %i or chunk %i before opening a workspace', async (size, chunk) => {
    const create = jest.fn();
    await expect(runExperiment(create, size, chunk, () => {})).rejects.toThrow(RangeError);
    expect(create).not.toHaveBeenCalled();
  },
);

it('cleans up an interrupted experiment before publishing a result', async () => {
  const fake = fakeWorkspace();
  const controller = new AbortController();
  await expect(runExperiment(async () => fake.workspace, CHUNK + 1, CHUNK, progress => {
    if (progress.stage === 'copy') controller.abort();
  }, controller.signal)).rejects.toThrow('Experiment cancelled');
  expect(fake.events.slice(-3)).toEqual(['result:abort', 'source:close', 'dispose']);
});

it('checks offset reads including nonzero seek, EOF, and invalid ranges', async () => {
  const bytes = Uint8Array.of(1, 2, 3, 4);
  const read = jest.fn(async (offset: number, length: number) => bytes.slice(offset, offset + length));
  const close = jest.fn();
  const source = checkedSource(bytes.length, read, close);
  await expect(source.readAt(3, 1)).resolves.toEqual(Uint8Array.of(4));
  await expect(source.readAt(1, 2)).resolves.toEqual(Uint8Array.of(2, 3));
  await expect(source.readAt(4, 0)).resolves.toEqual(Uint8Array.of());
  for (const [offset, length] of [[-1, 1], [NaN, 1], [0.5, 1], [3, 2], [5, 0], [0, -1]] as const) {
    await expect(source.readAt(offset, length)).rejects.toThrow(RangeError);
  }
  expect(read.mock.calls).toEqual([[3, 1], [1, 2]]);
  await source.close();
  await source.close();
  expect(close).toHaveBeenCalledTimes(1);
  await expect(source.readAt(0, 1)).rejects.toThrow('closed');
});

it('rejects concurrent I/O and commits only after the last sequential write resolves', async () => {
  let releaseWrite!: () => void;
  const append = jest.fn(() => new Promise<void>(resolve => { releaseWrite = resolve; }));
  const commit = jest.fn();
  const discard = jest.fn();
  const sink = checkedSink(3, append, commit, discard);
  await expect(sink.writeAt(1, Uint8Array.of(1))).rejects.toThrow(RangeError);
  await expect(sink.writeAt(0, new Uint8Array(4))).rejects.toThrow(RangeError);
  await expect(sink.commit()).rejects.toThrow('incomplete');
  const first = sink.writeAt(0, Uint8Array.of(3, 4));
  await expect(sink.writeAt(2, Uint8Array.of(5))).rejects.toThrow('busy');
  await expect(sink.commit()).rejects.toThrow('busy');
  await expect(sink.abort()).rejects.toThrow('busy');
  expect(commit).not.toHaveBeenCalled();
  releaseWrite();
  await first;
  const last = sink.writeAt(2, Uint8Array.of(5));
  releaseWrite();
  await last;
  await sink.commit();
  await sink.abort();
  expect(append.mock.calls).toEqual([[0, Uint8Array.of(3, 4)], [2, Uint8Array.of(5)]]);
  expect(commit).toHaveBeenCalledTimes(1);
  expect(discard).not.toHaveBeenCalled();
});

it('rejects overlapping reads and close until the outstanding read finishes', async () => {
  const pending = Promise.withResolvers<Uint8Array<ArrayBuffer>>();
  const read = jest.fn(() => pending.promise);
  const close = jest.fn();
  const source = checkedSource(2, read, close);
  const first = source.readAt(0, 1);
  // A missing busy guard must fail an assertion, not leave the second read hanging.
  const second = source.readAt(1, 1);
  const closing = source.close();
  pending.resolve(Uint8Array.of(5));
  await expect(first).resolves.toEqual(Uint8Array.of(5));
  await expect(second).rejects.toThrow('busy');
  await expect(closing).rejects.toThrow('busy');
  expect(read).toHaveBeenCalledTimes(1);
  expect(close).not.toHaveBeenCalled();
  await source.close();
  expect(close).toHaveBeenCalledTimes(1);
});

it('does not resolve commit while the asynchronous close is pending', async () => {
  const closing = Promise.withResolvers<void>();
  const finish = jest.fn(() => closing.promise);
  const sink = checkedSink(0, async () => {}, finish, () => {});
  const published = jest.fn();
  const commit = sink.commit().then(published);
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(finish).toHaveBeenCalledTimes(1);
  expect(published).not.toHaveBeenCalled();
  closing.resolve();
  await commit;
  expect(published).toHaveBeenCalledTimes(1);
});

it('rejects a repeated first chunk even if the copied file would match the faulty reads', async () => {
  const { workspace, events } = fakeWorkspace();
  const open = workspace.source.openSource;
  workspace.source.openSource = async () => {
    const reader = await open();
    return { ...reader, readAt: (_, length) => reader.readAt(0, length) };
  };
  await expect(runExperiment(async () => workspace, 10 * 1024 * 1024, 256 * 1024, () => {}))
    .rejects.toThrow('Source fixture SHA-256 mismatch');
  expect(events).toContain('result:commit');
  expect(events.slice(-2)).toEqual(['source:close', 'dispose']);
});
