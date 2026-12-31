import { createSha256 } from './hash';

export const MAX_CHUNK_BYTES = 1024 * 1024;

export interface FileSource {
  readonly size: number;
  readAt(offset: number, length: number): Promise<Uint8Array<ArrayBuffer>>;
  close(): Promise<void>;
}

export interface FileSink {
  writeAt(offset: number, bytes: Uint8Array<ArrayBuffer>): Promise<void>;
  commit(): Promise<void>;
  abort(): Promise<void>;
}

export interface ExperimentFile {
  openSource(): Promise<FileSource>;
  openSink(size: number): Promise<FileSink>;
}

export type ExportResult = 'download-requested' | 'saved' | 'share-sheet-closed';

export interface VerifiedFile {
  size: number;
  chunkBytes: number;
  resultHash: string;
}

export interface Workspace {
  source: ExperimentFile;
  result: ExperimentFile;
  removeSource(): Promise<void>;
  readonly snapshotCleanup?: () => Promise<void>;
  exportResult(expected: VerifiedFile & { signal?: AbortSignal }): Promise<ExportResult>;
  dispose(): Promise<void>;
}

export type CreateWorkspace = () => Promise<Workspace>;

export function checkedSource(
  size: number,
  read: FileSource['readAt'],
  release: () => void | Promise<void>,
): FileSource {
  let busy = false;
  let closed = false;

  return {
    size,
    async readAt(offset, length) {
      if (busy || closed) throw new Error('Reader is busy or closed');
      if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) ||
          offset < 0 || length < 0 || length > MAX_CHUNK_BYTES || offset > size - length) {
        throw new RangeError('Read range is outside the file or chunk budget');
      }
      if (length === 0) return new Uint8Array(0);
      busy = true;
      try {
        const bytes = await read(offset, length);
        if (bytes.byteLength !== length) throw new Error('Short read');
        return bytes;
      } finally {
        busy = false;
      }
    },
    async close() {
      if (busy) throw new Error('Reader is busy');
      if (closed) return;
      busy = true;
      try {
        await release();
        closed = true;
      } finally {
        busy = false;
      }
    },
  };
}

export function checkedSink(
  size: number,
  append: FileSink['writeAt'],
  finish: () => void | Promise<void>,
  discard: () => void | Promise<void>,
): FileSink {
  let offset = 0;
  let busy = false;
  let state: 'open' | 'failed' | 'closed' = 'open';

  return {
    async writeAt(position, bytes) {
      if (busy || state !== 'open') throw new Error('Writer is busy or closed');
      const length = bytes.byteLength;
      if (position !== offset || length === 0 || length > MAX_CHUNK_BYTES || length > size - offset) {
        throw new RangeError('Write must continue at the current offset within the chunk budget');
      }
      busy = true;
      try {
        await append(offset, bytes);
        offset += length;
      } catch (error) {
        state = 'failed';
        throw error;
      } finally {
        busy = false;
      }
    },
    async commit() {
      if (busy || state !== 'open') throw new Error('Writer is busy or closed');
      if (offset !== size) throw new Error('Cannot commit an incomplete file');
      busy = true;
      try {
        await finish();
        state = 'closed';
      } catch (error) {
        state = 'failed';
        throw error;
      } finally {
        busy = false;
      }
    },
    async abort() {
      if (busy) throw new Error('Writer is busy');
      if (state === 'closed') return;
      busy = true;
      try {
        await discard();
        state = 'closed';
      } finally {
        busy = false;
      }
    },
  };
}

export async function failAfterCleanup(error: unknown, cleanup: () => void | Promise<void>): Promise<never> {
  try {
    await cleanup();
  } catch (cleanupError) {
    const originalMessage = error instanceof Error ? error.message : String(error);
    const cleanupMessage = cleanupError instanceof Error ? cleanupError.message : String(cleanupError);
    throw new AggregateError([error, cleanupError], `${originalMessage}; cleanup failed: ${cleanupMessage}`, {
      cause: cleanupError,
    });
  }
  throw error;
}

export async function usingSource<T>(
  file: Pick<ExperimentFile, 'openSource'>, size: number, read: (source: FileSource) => Promise<T>,
): Promise<T> {
  const source = await file.openSource();
  let value: T;
  try {
    if (source.size !== size) throw new Error(`Expected ${size} bytes, found ${source.size}`);
    value = await read(source);
  } catch (error) {
    return failAfterCleanup(error, () => source.close());
  }
  await source.close();
  return value;
}

export async function verifyExport(file: Pick<ExperimentFile, 'openSource'>, expected: VerifiedFile) {
  const { size, chunkBytes, resultHash } = expected;
  if (!Number.isSafeInteger(chunkBytes) || chunkBytes < 1 || chunkBytes > MAX_CHUNK_BYTES) {
    throw new RangeError('Invalid chunk size');
  }
  await usingSource(file, size, async source => {
    const hash = createSha256();
    for (let offset = 0; offset < size; offset += chunkBytes) {
      hash.update(await source.readAt(offset, Math.min(chunkBytes, size - offset)));
    }
    if (hash.finish() !== resultHash) throw new Error('Export SHA-256 mismatch');
  });
}
