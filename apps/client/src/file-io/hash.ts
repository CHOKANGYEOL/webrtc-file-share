import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

export interface HashAdapter {
  update(bytes: Uint8Array): void;
  finish(): string;
}

export function createSha256(): HashAdapter {
  const hash = sha256.create();
  return {
    update: bytes => { hash.update(bytes); },
    finish: () => bytesToHex(hash.digest()),
  };
}
