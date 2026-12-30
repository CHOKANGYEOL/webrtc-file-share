import { Platform } from 'react-native';
import type { Peer } from './rtc';

// WebRTC returns -1 for unset limits. On iOS the Objective-C getters are uint16_t.
export const unsetLimit = Platform.OS === 'ios' ? 65535 : -1;

export async function createPeer(): Promise<Peer> {
  // Loading the native package can throw when a development build is missing.
  const { RTCPeerConnection } = await import('react-native-webrtc');
  return new RTCPeerConnection({ iceServers: [] });
}
