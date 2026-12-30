import type { Peer } from './rtc';

export const unsetLimit = null;

export function createPeer(): Peer {
  return new RTCPeerConnection({ iceServers: [] });
}
