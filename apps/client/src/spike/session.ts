import type { Channel, Peer, Signal } from './rtc';

export const signalLimit = 32_768;
const label = 's1-bytes';
const size = 256;

export interface Snapshot {
  phase: 'idle' | 'gathering' | 'offer' | 'answer' | 'connecting' | 'open' | 'matched' | 'closing' | 'closed' | 'error';
  peer: string;
  finalSignaling?: string;
  ice: string;
  channel: string;
  local: string;
  sent: number;
  received: number;
  error: string;
}

export const initial: Snapshot = {
  phase: 'idle', peer: 'new', ice: 'new', channel: '—', local: '', sent: 0, received: 0, error: '',
};

// Non-trickle ICE: transfer the complete local SDP once per side, without a server.
function validSdp(sdp: unknown): sdp is string {
  if (typeof sdp !== 'string' || sdp.length > signalLimit || !sdp.startsWith('v=0')) return false;
  const media = sdp.split(/\r?\n/).filter(line => line.startsWith('m='));
  return media.length === 1 && /^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel$/.test(media[0]!)
    && /^a=candidate:.+/m.test(sdp);
}

function parse(text: string, type: Signal['type']): Signal | null {
  if (text.length > signalLimit) return null;
  try {
    const value: unknown = JSON.parse(text);
    if (value && typeof value === 'object' && 'type' in value && value.type === type &&
      'sdp' in value && validSdp(value.sdp)) {
      return { type, sdp: value.sdp };
    }
  } catch {
    return null;
  }
  return null;
}

function fixture(offerer: boolean) {
  const bytes = new Uint8Array(size);
  for (let i = 0; i < size; i++) bytes[i] = offerer ? i : size - 1 - i;
  return bytes;
}

export function createSession(pc: Peer, report: (state: Snapshot) => void, unsetLimit: number | null) {
  let state = initial;
  let channel: Channel | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let candidateTimer: ReturnType<typeof setTimeout> | undefined;
  let role: Signal['type'] = 'offer';
  let stopped = false;
  let localSet = false;

  function update(patch: Partial<Snapshot>) {
    if (stopped) return;
    state = { ...state, ...patch };
    report(state);
  }

  function stop(error = '') {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    clearTimeout(candidateTimer);
    pc.removeEventListener('datachannel', incoming);
    pc.removeEventListener('connectionstatechange', connection);
    pc.removeEventListener('iceconnectionstatechange', connection);
    pc.removeEventListener('icegatheringstatechange', gathered);
    pc.removeEventListener('icecandidate', candidate);
    // Browser close() updates signalingState synchronously. The native bridge
    // can deliver the closed state later, independently of ICE state changes.
    function finish() {
      clearTimeout(timer);
      pc.removeEventListener('signalingstatechange', checkPeer);
      if (!error && pc.signalingState !== 'closed') error = 'Peer 종료 확인 시간 초과';
      report({ ...state, local: '', phase: error ? 'error' : 'closed', error,
        peer: pc.connectionState, finalSignaling: pc.signalingState,
        ice: pc.iceConnectionState, channel: channel?.readyState ?? '—' });
    }
    function checkPeer() {
      if (pc.signalingState === 'closed') finish();
    }
    function closePeer() {
      clearTimeout(timer);
      channel?.removeEventListener('close', closePeer);
      pc.close();
      if (error || pc.signalingState === 'closed') return finish();
      pc.addEventListener('signalingstatechange', checkPeer);
      timer = setTimeout(finish, 1500);
    }
    if (!error) report({ ...state, local: '', phase: 'closing', channel: channel?.readyState ?? '—' });
    if (channel) {
      channel.removeEventListener('open', opened);
      channel.removeEventListener('message', message);
      channel.removeEventListener('close', closed);
      channel.removeEventListener('error', failed);
      // Give SCTP time to close the stream before tearing down the transport.
      if (!error && (channel.readyState === 'open' || channel.readyState === 'closing')) {
        channel.addEventListener('close', closePeer);
        timer = setTimeout(() => {
          error = '데이터 채널 종료 확인 시간 초과';
          closePeer();
        }, 1500);
        if (channel.readyState === 'open') channel.close();
        return;
      }
      if (channel.readyState !== 'closed') channel.close();
    }
    closePeer();
  }

  function deadline(ms: number, reason: string) {
    clearTimeout(timer);
    timer = setTimeout(() => stop(reason), ms);
  }

  function connection() {
    const peer = pc.connectionState;
    const ice = pc.iceConnectionState;
    if (peer === 'failed' || ice === 'failed') return stop('연결 실패 · 같은 LAN과 기기 간 통신 허용 여부를 확인하세요.');
    if (peer === 'closed' || ice === 'closed') return closed();
    update({ peer, ice });
  }

  function closed() {
    stop(state.received === size ? '' : '바이트 확인 전에 연결이 종료됐습니다.');
  }
  function failed() { stop('데이터 채널 오류'); }

  function opened() {
    if (stopped || !channel || state.sent || channel.readyState !== 'open') return;
    try {
      channel.send(fixture(role === 'offer').buffer);
    } catch {
      return stop('바이너리 전송 실패');
    }
    deadline(15_000, '상대 바이트 수신 시간 초과');
    update({ phase: 'open', channel: 'open', sent: size, local: '' });
  }

  function message({ data }: { data: unknown }) {
    if (stopped) return;
    if (!state.sent || state.received || !(data instanceof ArrayBuffer) || data.byteLength !== size) {
      return stop('예상하지 않은 메시지 형식, 길이 또는 중복 수신');
    }
    const bytes = new Uint8Array(data);
    const expected = fixture(role !== 'offer');
    const mismatch = bytes.findIndex((byte, i) => byte !== expected[i]);
    if (mismatch !== -1) return stop('바이트 불일치 · 위치 ' + mismatch);
    clearTimeout(timer);
    update({ phase: 'matched', received: bytes.length });
  }

  function attach(next: Channel) {
    const limited = next.maxRetransmits !== unsetLimit || next.maxPacketLifeTime !== unsetLimit;
    if (channel || next.label !== label || !next.ordered || limited) {
      next.close();
      return stop('예상한 reliable ordered 채널이 아닙니다.');
    }
    channel = next;
    next.binaryType = 'arraybuffer';
    next.addEventListener('open', opened);
    next.addEventListener('message', message);
    next.addEventListener('close', closed);
    next.addEventListener('error', failed);
    update({ channel: next.readyState });
    opened();
  }

  function incoming(event: { channel: Channel }) {
    attach(event.channel);
  }

  // Android can report complete before the first Wi-Fi candidate. Allow a
  // burst of late candidates to update localDescription before publishing once.
  function candidate() {
    if (stopped || state.phase !== 'gathering' || pc.iceGatheringState !== 'complete') return;
    clearTimeout(candidateTimer);
    candidateTimer = setTimeout(gathered, 100);
  }

  function gathered() {
    if (stopped || !localSet || pc.iceGatheringState !== 'complete' || state.phase !== 'gathering') return;
    const sdp = pc.localDescription?.sdp;
    if (sdp && !/^a=candidate:/m.test(sdp)) return; // Keep the original 20 s deadline.
    if (!validSdp(sdp)) return stop('데이터 전용 SDP 또는 ICE 후보가 없습니다.');
    clearTimeout(candidateTimer);
    const local = JSON.stringify({ type: role, sdp });
    if (local.length > signalLimit) return stop('SDP 길이 제한 초과');
    deadline(180_000, '신호 교환 시간 초과 · 양쪽에서 다시 시작하세요.');
    update({ phase: role, local });
  }

  async function start(offer?: string) {
    if (stopped || state.phase !== 'idle') return;
    role = offer === undefined ? 'offer' : 'answer';
    update({ phase: 'gathering' });
    deadline(20_000, 'ICE 후보 수집 시간 초과');
    try {
      if (offer !== undefined) {
        const remote = parse(offer, 'offer');
        if (!remote) return stop('ICE 후보가 포함된 Offer JSON을 확인하세요.');
        await pc.setRemoteDescription(remote);
      } else {
        attach(pc.createDataChannel(label, { ordered: true }));
      }
      if (stopped) return;
      const { sdp } = role === 'offer' ? await pc.createOffer() : await pc.createAnswer();
      if (stopped) return;
      if (!sdp) return stop('로컬 SDP 생성 실패');
      await pc.setLocalDescription({ type: role, sdp });
      localSet = true;
      gathered();
    } catch {
      stop('SDP 협상 실패 · 새 Offer로 다시 시작하세요.');
    }
  }

  async function acceptAnswer(text: string) {
    if (stopped || state.phase !== 'offer') return;
    const remote = parse(text, 'answer');
    if (!remote) return stop('ICE 후보가 포함된 Answer JSON을 확인하세요.');
    update({ phase: 'connecting', local: '' });
    deadline(30_000, '연결 시간 초과 · 같은 LAN인지 확인하세요.');
    try {
      await pc.setRemoteDescription(remote);
    } catch {
      stop('Answer 적용 실패 · 양쪽에서 다시 시작하세요.');
    }
  }

  pc.addEventListener('datachannel', incoming);
  pc.addEventListener('connectionstatechange', connection);
  pc.addEventListener('iceconnectionstatechange', connection);
  pc.addEventListener('icegatheringstatechange', gathered);
  pc.addEventListener('icecandidate', candidate);
  return { start, acceptAnswer, close: () => stop() };
}
