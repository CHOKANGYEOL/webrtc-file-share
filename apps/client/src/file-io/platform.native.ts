import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { Platform } from 'react-native';
import { trackSaf } from './safCleanup';
import { usingSource, checkedSink, checkedSource, failAfterCleanup, verifyExport,
  type ExperimentFile, type VerifiedFile, type Workspace } from './storage';

function experimentFile(file: File): ExperimentFile {
  return {
    async openSource() {
      const handle = file.open(FileMode.ReadOnly);
      try {
        const size = handle.size;
        if (size === null) throw new Error('File size unavailable');
        return checkedSource(size, async (offset, length) => {
          handle.offset = offset;
          const bytes = await handle.readBytes(length);
          if (handle.offset !== offset + length) throw new Error('Short read');
          return bytes;
        }, () => handle.close());
      } catch (error) {
        return failAfterCleanup(error, () => handle.close());
      }
    },
    async openSink(size) {
      file.create();
      const handle = file.open(FileMode.ReadWrite);
      return checkedSink(size, async (offset, bytes) => {
        handle.offset = offset;
        await handle.writeBytes(bytes);
        if (handle.offset !== offset + bytes.byteLength) throw new Error('Short write');
      }, () => handle.close(), () => handle.close());
    },
  };
}

type ExportRequest = VerifiedFile & { signal?: AbortSignal };

function checkActive({ signal }: ExportRequest) {
  if (signal?.aborted) throw new Error('Export cancelled');
}

async function copyToDocument(snapshot: File, output: File, expected: ExportRequest) {
  const { size, chunkBytes } = expected;
  await usingSource(experimentFile(snapshot), size, async source => {
    const writer = output.open(FileMode.WriteOnly);
    try {
      for (let offset = 0; offset < size; offset += chunkBytes) {
        checkActive(expected);
        const bytes = await source.readAt(offset, Math.min(chunkBytes, size - offset));
        await writer.writeBytes(bytes);
        if (writer.offset !== offset + bytes.length) throw new Error('Short SAF write');
      }
    } catch (error) {
      return failAfterCleanup(error, () => writer.close());
    }
    writer.close();
  });
}

async function exportToAndroidDirectory(snapshot: File, expected: ExportRequest, name: string) {
  const directory = await Directory.pickDirectoryAsync();
  checkActive(expected);
  let output: File | undefined;
  await trackSaf(name, async () => {
    // Keep the provider-issued document, never infer ownership from a listing.
    output = directory.createFile(name, 'application/octet-stream');
    await copyToDocument(snapshot, output, expected);
    if (output.size !== expected.size) throw new Error('Exported file size mismatch');
    await verifyExport(experimentFile(output), expected);
  }, async () => {
    // Expo can recursively delete even a File if its URI now resolves to a directory.
    // The user removes the failed output in Files. Only recheck the original tree.
    const tree = await Directory.pickDirectoryAsync(directory.uri);
    if (tree.uri !== directory.uri || !tree.exists) throw new Error('같은 폴더의 접근 권한을 확인하세요.');
    const entries = tree.list();
    if (output?.exists || entries.some(entry => entry.uri === output?.uri || entry.name === name)) {
      throw new Error('SAF 대상이 남아 있습니다. 파일 앱에서 확인하세요.');
    }
    if (!tree.exists) throw new Error('SAF 폴더 접근 권한을 확인하세요.');
  });
}

async function handOff(snapshot: File, expected: ExportRequest, name: string) {
  await verifyExport(experimentFile(snapshot), expected);
  checkActive(expected);
  if (Platform.OS === 'android') {
    await exportToAndroidDirectory(snapshot, expected, name);
    return 'saved' as const;
  }
  if (!await isAvailableAsync()) throw new Error('Local sharing is unavailable');
  await shareAsync(snapshot.uri, { mimeType: 'application/octet-stream', UTI: 'public.data' });
  return 'share-sheet-closed' as const;
}

export async function createWorkspace(): Promise<Workspace> {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const directory = new Directory(Paths.cache, `s2-${id}`);
  directory.create();
  const source = new File(directory, 'source.bin');
  const result = new File(directory, `s2-${id}.bin`);
  let attempt = 0;
  let exporting = false;
  let snapshotCleanup: Workspace['snapshotCleanup'];

  return {
    source: experimentFile(source),
    result: experimentFile(result),
    async removeSource() { source.delete(); },
    get snapshotCleanup() { return snapshotCleanup; },
    async exportResult(expected) {
      if (exporting || snapshotCleanup) throw new Error('내보내기 또는 임시 복사본 정리가 필요합니다.');
      const snapshot = new File(directory, `s2-${id}-verified.bin`);
      exporting = true;
      try {
        await result.copy(snapshot);
        return await handOff(snapshot, expected, `s2-${id}-${++attempt}.bin`);
      } finally {
        exporting = false;
        try {
          if (snapshot.exists) snapshot.delete();
        } catch {
          const retry = async () => {
            if (snapshotCleanup !== retry) return;
            if (snapshot.exists) snapshot.delete();
            snapshotCleanup = undefined;
          };
          snapshotCleanup = retry;
        }
      }
    },
    async dispose() {
      if (directory.exists) directory.delete();
    },
  };
}
