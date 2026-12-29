import { describe, expect, it } from 'vitest';
import { isFileMetadata, isValidOffset } from '../src/index.js';

describe('file metadata', () => {
  it('accepts an empty file and a Unicode label up to the limit', () => {
    expect(isFileMetadata({ displayName: '가'.repeat(255), size: 0 })).toBe(true);
  });

  it.each(['한글', '가', 'e\u0301', '👩🏽‍💻', '🏳️‍🌈', '1️⃣'])(
    'accepts intact Unicode labels %j',
    (displayName) => {
      expect(isFileMetadata({ displayName, size: 1 })).toBe(true);
    },
  );

  it.each([
    '\u200b', '\u2060', '\u200d', '\u3164', '\u2800', ' \u0301\ufe0f ',
    '.\u200b.', 'a\u2028b', 'a\u2029b', '\ud800', 'x\udfff.txt',
  ])('rejects invisible, multiline or malformed labels %j', (displayName) => {
    expect(isFileMetadata({ displayName, size: 1 })).toBe(false);
  });

  it.each(['', ' ', '.', '.. ', '../file', 'a\\b', 'a\0b', 'a\nb', 'a\u202eb', 'x'.repeat(256)])(
    'rejects ambiguous or unsafe display name %j',
    (displayName) => {
      expect(isFileMetadata({ displayName, size: 1 })).toBe(false);
    },
  );

  it.each([null, [], {}, { displayName: 42, size: 1 }, { displayName: 'a' }])(
    'rejects malformed metadata %j',
    (value) => {
      expect(isFileMetadata(value)).toBe(false);
    },
  );
});

describe('byte boundaries', () => {
  it.each([-1, 1.5, NaN, Infinity, '1', Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid byte count %s as either size or offset',
    (value) => {
      expect(isFileMetadata({ displayName: 'file', size: value })).toBe(false);
      expect(isValidOffset(0, value)).toBe(false);
      expect(isValidOffset(value, Number.MAX_SAFE_INTEGER)).toBe(false);
    },
  );

  it('allows the exact end, including an empty file, but never beyond it', () => {
    expect(isValidOffset(0, 0)).toBe(true);
    expect(isValidOffset(0, 3)).toBe(true);
    expect(isValidOffset(2, 3)).toBe(true);
    expect(isValidOffset(3, 3)).toBe(true);
    expect(isValidOffset(4, 3)).toBe(false);
    expect(isValidOffset(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)).toBe(true);
  });
});
