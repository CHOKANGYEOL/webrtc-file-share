import { checkedSink, checkedSource, verifyExport, type ExperimentFile, type Workspace } from './storage';

function sourceFor(file: File) {
  return checkedSource(file.size, async (offset, length) =>
    new Uint8Array(await file.slice(offset, offset + length).arrayBuffer()), () => {});
}

function experimentFile(directory: FileSystemDirectoryHandle, name: string): ExperimentFile {
  return {
    async openSource() {
      const handle = await directory.getFileHandle(name);
      return sourceFor(await handle.getFile());
    },
    async openSink(size) {
      const handle = await directory.getFileHandle(name, { create: true });
      const stream = await handle.createWritable();
      return checkedSink(size, (position, bytes) => stream.write({
        type: 'write',
        position,
        data: bytes,
      }), () => stream.close(), () => stream.abort());
    },
  };
}

export async function createWorkspace(): Promise<Workspace> {
  if (!globalThis.isSecureContext || typeof navigator.storage?.getDirectory !== 'function') {
    throw new Error('OPFS requires a supported browser and a secure context');
  }
  const root = await navigator.storage.getDirectory();
  const directoryName = `s2-${crypto.randomUUID()}`;
  const directory = await root.getDirectoryHandle(directoryName, { create: true });
  const sourceName = 'source.bin';
  const resultName = `${directoryName}.bin`;
  let downloadUrl: string | undefined;

  return {
    source: experimentFile(directory, sourceName),
    result: experimentFile(directory, resultName),
    removeSource: () => directory.removeEntry(sourceName),
    async exportResult(expected) {
      const handle = await directory.getFileHandle(resultName);
      const snapshot = await handle.getFile();
      // Never reopen by path between hashing and handing this File to the browser.
      await verifyExport({ openSource: async () => sourceFor(snapshot) }, expected);
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
      downloadUrl = URL.createObjectURL(snapshot);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = resultName;
      document.body.append(link);
      try {
        link.click();
      } finally {
        link.remove();
      }
      return 'download-requested';
    },
    async dispose() {
      if (downloadUrl) {
        URL.revokeObjectURL(downloadUrl);
        downloadUrl = undefined;
      }
      try {
        await root.removeEntry(directoryName, { recursive: true });
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error;
      }
    },
  };
}
