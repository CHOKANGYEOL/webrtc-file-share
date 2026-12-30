// Narrow common surface of the browser and react-native-webrtc event targets.
interface Events<Map> {
  addEventListener<K extends keyof Map & string>(name: K, handler: (event: Map[K]) => void): void;
  removeEventListener<K extends keyof Map & string>(name: K, handler: (event: Map[K]) => void): void;
}

export interface Channel extends Events<{
  open: unknown;
  close: unknown;
  error: unknown;
  message: { data: unknown };
}> {
  readonly label: string;
  readonly ordered: boolean;
  readonly maxRetransmits: number | null | undefined;
  readonly maxPacketLifeTime: number | null | undefined;
  readonly readyState: string;
  binaryType: string;
  send(payload: ArrayBuffer): void;
  close(): void;
}

export type Signal = { type: 'offer' | 'answer'; sdp: string };

export interface Peer extends Events<{
  datachannel: { channel: Channel };
  signalingstatechange: unknown;
  connectionstatechange: unknown;
  iceconnectionstatechange: unknown;
  icegatheringstatechange: unknown;
  icecandidate: unknown;
}> {
  readonly connectionState: string;
  readonly signalingState: string;
  readonly iceConnectionState: string;
  readonly iceGatheringState: string;
  readonly localDescription: { type: string | null; sdp: string } | null;
  createOffer(): Promise<{ sdp?: string }>;
  createAnswer(): Promise<{ sdp?: string }>;
  setLocalDescription(signal: Signal): Promise<void>;
  setRemoteDescription(signal: Signal): Promise<void>;
  createDataChannel(label: string, options: { ordered: true }): Channel;
  close(): void;
}
