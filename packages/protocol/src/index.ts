export interface FileMetadata {
  readonly displayName: string;
  readonly size: number;
}

function isByteCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

// A label for display only. Storage adapters must choose their own local paths.
export function isFileMetadata(value: unknown): value is FileMetadata {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  if (!('displayName' in value) || !('size' in value)) return false;
  const { displayName, size } = value;
  if (typeof displayName !== 'string' || displayName.length > 255 || !isByteCount(size)) {
    return false;
  }
  const name = displayName.trim();
  return name !== '' && name !== '.' && name !== '..' &&
    !/[\\/\p{Cc}\p{Bidi_Control}]/u.test(displayName);
}

export function isValidOffset(offset: unknown, fileSize: unknown): offset is number {
  return isByteCount(fileSize) && isByteCount(offset) && offset <= fileSize;
}
