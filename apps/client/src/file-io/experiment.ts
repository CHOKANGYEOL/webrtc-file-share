import { createSha256 } from './hash';
import { failAfterCleanup, MAX_CHUNK_BYTES, type CreateWorkspace, type ExperimentFile,
  usingSource, type FileSink, type Workspace } from './storage';

const PROGRESS_INTERVAL = 4 * 1024 * 1024;

// Independent Python hashlib fixtures for both UI sizes (docs/S2_FILE_IO.md).
const fixtureHashes = new Map([
  [10 * 1024 * 1024, 'd4aede19dd7a72f928fe767f3051fae1ca4d59e0486e97be2de3672fd69d15ee'],
  [100 * 1024 * 1024, '9f8cab9214183d9915db8c8addea0efe98730ef159e921855ecfa867d22736ea'],
]);

export interface Progress {
  stage: 'generate' | 'copy' | 'verify';
  offset: number;
  size: number;
}

export interface ExperimentResult {
  size: number;
  chunkBytes: number;
  elapsedMs: number;
  payloadLimitBytes: number;
  sourceHash: string;
  resultHash: string;
  workspace: Workspace;
}

async function usingSink<T>(
  file: ExperimentFile, size: number, write: (sink: FileSink) => Promise<T>,
): Promise<T> {
  const sink = await file.openSink(size);
  try {
    const value = await write(sink);
    await sink.commit();
    return value;
  } catch (error) {
    return failAfterCleanup(error, () => sink.abort());
  }
}

export async function runExperiment(
  createWorkspace: CreateWorkspace,
  size: number,
  chunkBytes: number,
  onProgress: (progress: Progress) => void,
  signal?: AbortSignal,
): Promise<ExperimentResult> {
  if (!Number.isSafeInteger(size) || size < 0) throw new RangeError('Invalid file size');
  if (!Number.isSafeInteger(chunkBytes) || chunkBytes < 1 || chunkBytes > MAX_CHUNK_BYTES) {
    throw new RangeError('Invalid chunk size');
  }

  function checkCancelled() {
    if (signal?.aborted) throw new Error('Experiment cancelled');
  }

  async function chunks(stage: Progress['stage'], processChunk: (offset: number, length: number) => Promise<void>) {
    onProgress({ stage, offset: 0, size });
    let reportedAt = 0;
    for (let offset = 0; offset < size;) {
      checkCancelled();
      const length = Math.min(chunkBytes, size - offset);
      await processChunk(offset, length);
      offset += length;
      if (offset - reportedAt >= PROGRESS_INTERVAL || offset === size) {
        onProgress({ stage, offset, size });
        reportedAt = offset;
        await new Promise<void>(resolve => setTimeout(resolve, 0));
      }
    }
    checkCancelled();
  }

  checkCancelled();
  const startedAt = performance.now();
  const workspace = await createWorkspace();
  const payloadLimitBytes = Math.min(size, chunkBytes);
  try {
    await usingSink(workspace.source, size, async sink => {
      const scratch = new Uint8Array(payloadLimitBytes);
      return chunks('generate', async (offset, length) => {
        for (let index = 0; index < length; index += 1) {
          const position = offset + index;
          scratch[index] = ((position % 251) + (Math.floor(position / 65536) % 253)) % 256;
        }
        await sink.writeAt(offset, scratch.subarray(0, length));
      });
    });

    const sourceHash = await usingSource(workspace.source, size, source =>
      usingSink(workspace.result, size, async sink => {
        const hash = createSha256();
        await chunks('copy', async (offset, length) => {
          const bytes = await source.readAt(offset, length);
          hash.update(bytes);
          await sink.writeAt(offset, bytes);
        });
        return hash.finish();
      }),
    );

    const expected = fixtureHashes.get(size);
    if (expected && sourceHash !== expected) throw new Error('Source fixture SHA-256 mismatch');

    const resultHash = await usingSource(workspace.result, size, async result => {
      const hash = createSha256();
      await chunks('verify', async (offset, length) => {
        hash.update(await result.readAt(offset, length));
      });
      return hash.finish();
    });

    if (sourceHash !== resultHash) throw new Error('SHA-256 mismatch');
    await workspace.removeSource();
    checkCancelled();
    return { size, chunkBytes, elapsedMs: performance.now() - startedAt, payloadLimitBytes,
      sourceHash, resultHash, workspace };
  } catch (error) {
    return failAfterCleanup(error, () => workspace.dispose());
  }
}
