import type { Channel, Peer, Signal } from '../src/spike/rtc';
import { createSession, initial, type Snapshot } from '../src/spike/session';

const sdp = 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
const complete = sdp + 'a=candidate:1 1 udp 10 192.0.2.1 5000 typ host\r\n';
const both = complete + 'a=candidate:2 1 udp 20 192.0.2.2 5001 typ host\r\n';
const ascending = Uint8Array.from(Array.from({ length: 256 }).keys());
const descending = ascending.slice().reverse();
const offer = JSON.stringify({ type: 'offer', sdp: complete });
const answer = JSON.stringify({ type: 'answer', sdp: complete });

function events() {
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  return {
    addEventListener: jest.fn((key, fn) => {
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key)?.add(fn);
    }),
    removeEventListener: jest.fn((key, fn) => listeners.get(key)?.delete(fn)),
    emit(key: string, event: unknown = {}) {
      listeners.get(key)?.forEach(fn => fn(event));
    },
    active: () => [...listeners.values()].some(set => set.size),
  };
}

function rig(unsetLimit: number | null = -1) {
  const channel = {
    ...events(),
    readyState: 'connecting', label: 's1-bytes', ordered: true, binaryType: 'blob',
    maxRetransmits: unsetLimit, maxPacketLifeTime: unsetLimit,
    send: jest.fn<void, [ArrayBuffer]>(), close: jest.fn(),
  } satisfies Channel;

  const pc = {
    ...events(),
    connectionState: 'new', signalingState: 'stable', iceConnectionState: 'new', iceGatheringState: 'new',
    localDescription: { type: 'offer', sdp },
    createOffer: jest.fn(async () => ({ sdp })),
    createAnswer: jest.fn(async () => ({ sdp })),
    setLocalDescription: jest.fn(async (signal: Signal) => { pc.localDescription = signal; }),
    setRemoteDescription: jest.fn(async () => {}),
    createDataChannel: jest.fn(() => channel),
    close: jest.fn(() => {
      pc.connectionState = 'closed';
      pc.iceConnectionState = 'closed';
      pc.signalingState = 'closed';
    }),
  } satisfies Peer;
  const reports: Snapshot[] = [];
  const session = createSession(pc, state => reports.push(state), unsetLimit);
  channel.close.mockImplementation(() => {
    if (channel.readyState === 'connecting') {
      channel.readyState = 'closed';
      channel.emit('close');
    }
  });
  function gather() {
    pc.localDescription.sdp = complete;
    pc.iceGatheringState = 'complete';
    pc.emit('icegatheringstatechange');
    jest.advanceTimersByTime(100);
  }
  function open() {
    channel.readyState = 'open';
    channel.emit('open');
  }
  return { pc, channel, session, gather, open, reports, state: () => reports.at(-1) ?? initial };
}

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => jest.useRealTimers());

it('exchanges complete SDP once and compares both ordered binary patterns', async () => {
  const a = rig();
  const b = rig();
  await a.session.start();
  expect(a.pc.createDataChannel).toHaveBeenCalledWith('s1-bytes', { ordered: true });
  expect(a.state().local).toBe('');
  a.gather();
  expect(a.state().local).toBe(offer);
  await b.session.start(a.state().local);
  expect(b.pc.setRemoteDescription).toHaveBeenCalledWith(JSON.parse(offer));
  expect(b.pc.createDataChannel).not.toHaveBeenCalled();
  b.gather();
  expect(b.state().local).toBe(answer);
  await a.session.acceptAnswer(b.state().local);
  expect(a.pc.setRemoteDescription).toHaveBeenCalledWith(JSON.parse(answer));
  a.open();
  b.channel.readyState = 'open';
  b.pc.emit('datachannel', { channel: b.channel });
  b.open(); // Native can fire open after reporting an already-open channel.
  for (const [sender, receiver] of [[a, b], [b, a]] as const) {
    expect(sender.channel.send).toHaveBeenCalledTimes(1);
    expect(sender.channel.binaryType).toBe('arraybuffer');
    expect(sender.state().channelOrigin).toBe(sender === a ? 'local' : 'remote');
    const data = sender.channel.send.mock.calls[0]![0];
    expect(data).toBeInstanceOf(ArrayBuffer);
    const expected = sender === a ? ascending : descending;
    expect(new Uint8Array(data)).toEqual(expected);
    receiver.channel.emit('message', { data: expected.slice().buffer });
    expect(receiver.state()).toMatchObject({ phase: 'matched', received: 256, sent: 256, local: '' });
  }
  a.session.close();
  a.session.close();
  expect(a.channel.close).toHaveBeenCalledTimes(1);
  expect(a.pc.close).not.toHaveBeenCalled();
  for (const side of [a, b]) {
    side.channel.readyState = 'closed';
    side.channel.emit('close');
    expect(side.state()).toMatchObject({
      phase: 'closed', channel: 'closed', finalSignaling: 'closed', received: 256,
    });
    expect(side.pc.close).toHaveBeenCalledTimes(1);
    expect(side.channel.active()).toBe(false);
    expect(side.pc.active()).toBe(false);
  }
});

it.each(['broken', answer, JSON.stringify({ type: 'offer', sdp }),
  JSON.stringify({ type: 'offer', sdp: complete + 'm=audio 9 RTP/AVP 0\r\n' }),
])('rejects malformed, wrong-role, incomplete or media descriptions %#', async text => {
  const r = rig();
  await r.session.start(text);
  expect(r.pc.setRemoteDescription).not.toHaveBeenCalled();
  expect(r.state().phase).toBe('error');
  expect(r.pc.close).toHaveBeenCalled();
});

it.each([{ ordered: false }, { maxPacketLifeTime: 1 }, { maxRetransmits: 0 }])(
  'rejects a nonconforming channel %j', async options => {
    const r = rig();
    Object.assign(r.channel, options);
    await r.session.start();
    expect(r.state().phase).toBe('error');
    expect(r.channel.close).toHaveBeenCalledTimes(1);
    expect(r.pc.createOffer).not.toHaveBeenCalled();
  },
);

it('does not resume pending negotiation after disposal', async () => {
  const r = rig();
  const pending = r.session.start();
  r.session.close();
  await pending;
  r.gather();
  expect(r.pc.setLocalDescription).not.toHaveBeenCalled();
  expect(r.state().phase).toBe('closed');
});

it('cleans up a stalled ICE gather and a missing close event', async () => {
  const a = rig();
  await a.session.start();
  jest.advanceTimersByTime(20_000);
  expect(a.state().phase).toBe('error');
  expect(a.pc.close).toHaveBeenCalledTimes(1);
  const b = rig();
  await b.session.start();
  b.open();
  b.session.close();
  jest.advanceTimersByTime(1500);
  expect(b.state()).toMatchObject({ phase: 'error', channel: 'open', error: '데이터 채널 종료 확인 시간 초과' });
  expect(b.pc.close).toHaveBeenCalledTimes(1);
  expect(b.channel.active()).toBe(false);
  expect(jest.getTimerCount()).toBe(0);
});

it('waits for native signaling closure and keeps the last reported ICE state', async () => {
  const r = rig();
  r.pc.close.mockImplementation(() => {});
  await r.session.start();
  r.gather();
  r.open();
  r.session.close();
  r.channel.readyState = 'closed';
  r.channel.emit('close');
  r.pc.emit('signalingstatechange');
  expect(r.state()).toMatchObject({ phase: 'closing', local: '' });
  r.pc.signalingState = 'closed';
  r.pc.emit('signalingstatechange');
  expect(r.state()).toMatchObject({ phase: 'closed', finalSignaling: 'closed', ice: 'new' });
  expect(r.pc.active()).toBe(false);
  expect(jest.getTimerCount()).toBe(0);
});

it('does not claim peer closure when the bridge never confirms it', async () => {
  const r = rig();
  r.pc.close.mockImplementation(() => {});
  await r.session.start(offer);
  r.gather();
  r.session.close();
  jest.advanceTimersByTime(1500);
  expect(r.state()).toMatchObject({
    phase: 'error', finalSignaling: 'stable', channel: '—', local: '', error: 'Peer 종료 확인 시간 초과',
  });
  expect(r.pc.active()).toBe(false);
  expect(jest.getTimerCount()).toBe(0);
});

it('flags a remote close before receiving the expected bytes', async () => {
  const r = rig();
  await r.session.start();
  r.gather();
  await r.session.acceptAnswer(answer);
  r.open();
  r.channel.readyState = 'closed';
  r.channel.emit('close');
  expect(r.state()).toMatchObject({ phase: 'error', sent: 256, received: 0, local: '' });
  expect(r.pc.close).toHaveBeenCalledTimes(1);
});

it.each([null, -1, 65535])('accepts both unset limits for the selected bridge (%s)', async unset => {
  const r = rig(unset);
  await r.session.start();
  r.gather();
  expect(r.state().phase).toBe('offer');
  r.session.close();
});

it('does not treat a finite browser retransmission count as the iOS sentinel', async () => {
  const r = rig(null);
  r.channel.maxRetransmits = 65535;
  await r.session.start();
  expect(r.state().phase).toBe('error');
});

it('discards local SDP and closes on ICE failure', async () => {
  const r = rig();
  await r.session.start();
  r.gather();
  r.pc.iceConnectionState = 'failed';
  r.pc.emit('iceconnectionstatechange');
  expect(r.state()).toMatchObject({ phase: 'error', local: '' });
  expect(r.channel.close).toHaveBeenCalledTimes(1);
  expect(r.pc.close).toHaveBeenCalledTimes(1);
});

it('publishes one complete offer when Android delivers candidates after gathering completes', async () => {
  const r = rig();
  await r.session.start();
  r.pc.iceGatheringState = 'complete';
  r.pc.emit('icegatheringstatechange');
  expect(r.state()).toMatchObject({ phase: 'gathering', local: '' });
  r.pc.localDescription.sdp = complete;
  r.pc.emit('icecandidate');
  jest.advanceTimersByTime(50);
  r.pc.localDescription.sdp = both;
  r.pc.emit('icecandidate');
  jest.advanceTimersByTime(99);
  expect(r.state()).toMatchObject({ phase: 'gathering', local: '' });
  jest.advanceTimersByTime(1);
  expect(r.state().phase).toBe('offer');
  expect(JSON.parse(r.state().local)).toEqual({ type: 'offer', sdp: both });
  r.pc.localDescription.sdp = complete;
  r.pc.emit('icecandidate');
  jest.advanceTimersByTime(100);
  expect(JSON.parse(r.state().local).sdp).toBe(both);
  expect(r.pc.createOffer).toHaveBeenCalledTimes(1);
  r.session.close();
  expect(r.pc.active()).toBe(false);
  expect(jest.getTimerCount()).toBe(0);
});

it('never publishes candidate-free SDP or extends the initial ICE deadline', async () => {
  const r = rig();
  await r.session.start();
  r.pc.iceGatheringState = 'complete';
  r.pc.emit('icegatheringstatechange');
  jest.advanceTimersByTime(19_990);
  r.pc.emit('icecandidate');
  jest.advanceTimersByTime(10);
  expect(r.state()).toMatchObject({ phase: 'error', error: 'ICE 후보 수집 시간 초과', local: '' });
  expect(r.pc.close).toHaveBeenCalledTimes(1);
  expect(r.pc.active()).toBe(false);
  expect(jest.getTimerCount()).toBe(0);
});

it('cancels pending candidate processing on exit', async () => {
  const r = rig();
  await r.session.start(offer);
  r.pc.iceGatheringState = 'complete';
  r.pc.emit('icegatheringstatechange');
  r.pc.localDescription.sdp = complete;
  r.pc.emit('icecandidate');
  r.session.close();
  expect(jest.getTimerCount()).toBe(0);
  expect(r.pc.active()).toBe(false);
  expect(r.state()).toMatchObject({ phase: 'closed', local: '' });
});

it.each(['candidate first', 'complete first', 'local description last', 'repeated complete'])(
  'waits for the last ICE update before publishing once (%s)', async order => {
    const r = rig();
    const pending = Promise.withResolvers<void>();
    r.pc.setLocalDescription.mockReturnValueOnce(pending.promise);
    const start = r.session.start();
    await Promise.resolve();
    expect(r.pc.setLocalDescription).toHaveBeenCalled();
    if (order !== 'local description last') {
      pending.resolve();
      await start;
    }
    r.pc.localDescription.sdp = order === 'repeated complete' ? sdp : complete;
    if (order === 'candidate first') r.pc.emit('icecandidate');
    r.pc.iceGatheringState = 'complete';
    r.pc.emit('icegatheringstatechange');
    r.pc.localDescription.sdp = complete;
    if (order !== 'candidate first') r.pc.emit('icecandidate');
    if (order === 'local description last') {
      jest.advanceTimersByTime(140);
      expect(r.state().local).toBe('');
      pending.resolve();
      await start;
    }
    if (order === 'repeated complete') {
      jest.advanceTimersByTime(40);
      r.pc.emit('icegatheringstatechange');
    }
    jest.advanceTimersByTime(99);
    expect(r.state()).toMatchObject({ phase: 'gathering', local: '' });
    r.pc.localDescription.sdp = both;
    r.pc.emit('icecandidate');
    jest.advanceTimersByTime(99);
    expect(r.state().local).toBe('');
    jest.advanceTimersByTime(1);
    expect(JSON.parse(r.state().local)).toEqual({ type: 'offer', sdp: both });
    r.pc.emit('icegatheringstatechange');
    r.pc.emit('icecandidate');
    jest.advanceTimersByTime(100);
    expect(r.reports.filter(snapshot => snapshot.local)).toHaveLength(1);
    r.session.close();
    expect(jest.getTimerCount()).toBe(0);
  },
);

it('keeps the 20 s absolute deadline even with a candidate in the settling window', async () => {
  const r = rig();
  await r.session.start(offer);
  jest.advanceTimersByTime(19_950);
  r.pc.localDescription.sdp = complete;
  r.pc.iceGatheringState = 'complete';
  r.pc.emit('icegatheringstatechange');
  jest.advanceTimersByTime(49);
  expect(r.state().phase).toBe('gathering');
  jest.advanceTimersByTime(1);
  expect(r.state()).toMatchObject({ phase: 'error', error: 'ICE 후보 수집 시간 초과', local: '' });
  expect(jest.getTimerCount()).toBe(0);
});

async function connectedOffer() {
  const r = rig();
  await r.session.start();
  r.gather();
  await r.session.acceptAnswer(answer);
  r.open();
  return r;
}

function expectMessageRejection(r: ReturnType<typeof rig>, data: unknown, error: string) {
  r.pc.close.mockImplementation(() => {});
  r.channel.emit('message', { data });

  // A remote close alone would also produce an error before any bytes matched.
  expect(r.state()).toMatchObject({ phase: 'closing', received: 0, error });
  expect(r.channel.close).toHaveBeenCalledTimes(1);
  expect(r.pc.close).not.toHaveBeenCalled();

  jest.advanceTimersByTime(1);
  r.channel.readyState = 'closed';
  r.channel.emit('close');
  expect(r.pc.close).toHaveBeenCalledTimes(1);
  expect(r.state()).toMatchObject({ phase: 'closing', channel: 'closed', error });

  jest.advanceTimersByTime(1);
  r.pc.signalingState = 'closed';
  r.pc.emit('signalingstatechange');
  expect(r.state()).toMatchObject({ phase: 'error', finalSignaling: 'closed', received: 0, error });
  expect(jest.getTimerCount()).toBe(0);
}

const invalidMessage = '예상하지 않은 메시지 형식, 길이 또는 중복 수신';
it.each([
  ['nonbinary text', 'text', invalidMessage],
  ['255 zero bytes', new ArrayBuffer(255), invalidMessage],
  ['255-byte valid prefix', descending.slice(0, 255).buffer, invalidMessage],
  ['empty buffer', new ArrayBuffer(0), invalidMessage],
  ['257 bytes with a valid prefix', new Uint8Array([...descending, 42]).buffer, invalidMessage],
  ['256 corrupt bytes', new ArrayBuffer(256), '바이트 불일치 · 위치 0'],
] as const)('rejects %s before the close events', async (_, data, error) => {
  expectMessageRejection(await connectedOffer(), data, error);
});

it.each([
  ['offer', 0], ['offer', 128], ['offer', 255],
  ['answer', 0], ['answer', 128], ['answer', 255],
] as const)('rejects a single corrupted byte on %s at offset %i', async (role, index) => {
  const r = role === 'offer' ? await connectedOffer() : rig();
  if (role === 'answer') {
    await r.session.start(offer);
    r.gather();
    r.pc.emit('datachannel', { channel: r.channel });
    r.open();
  }
  const bytes = (role === 'offer' ? descending : ascending).slice();
  bytes[index] = bytes[index]! ^ 1;
  expectMessageRejection(r, bytes.buffer, '바이트 불일치 · 위치 ' + index);
});

it('rejects a second valid message without counting it twice', async () => {
  const r = await connectedOffer();
  r.channel.emit('message', { data: descending.slice().buffer });
  expect(r.state()).toMatchObject({ phase: 'matched', received: 256 });
  jest.advanceTimersByTime(15_000);
  expect(r.state().phase).toBe('matched');
  r.channel.emit('message', { data: descending.slice().buffer });
  r.channel.readyState = 'closed';
  r.channel.emit('close');
  expect(r.state()).toMatchObject({ phase: 'error', received: 256, error: expect.stringContaining('중복 수신') });
});

it.each([
  ['offer', 180_000, '신호 교환 시간 초과'],
  ['answer', 180_000, '신호 교환 시간 초과'],
  ['connecting', 30_000, '연결 시간 초과'],
  ['open', 15_000, '상대 바이트 수신 시간 초과'],
] as const)('expires %s exactly at %i ms', async (phase, ms, reason) => {
  const r = rig();
  await r.session.start(phase === 'answer' ? offer : undefined);
  r.gather();
  if (phase === 'connecting' || phase === 'open') {
    jest.advanceTimersByTime(179_999);
    await r.session.acceptAnswer(answer);
  }
  if (phase === 'open') {
    jest.advanceTimersByTime(29_999);
    r.open();
  }
  jest.advanceTimersByTime(ms - 1);
  expect(r.state()).toMatchObject({ phase, error: '' });
  jest.advanceTimersByTime(1);
  expect(r.state().error).toContain(reason);
  if (phase === 'open') {
    r.channel.readyState = 'closed';
    r.channel.emit('close');
  }
  expect(r.state()).toMatchObject({ phase: 'error', local: '', error: expect.stringContaining(reason) });
  expect(r.pc.close).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
});

it.each(['error', 'cancel'])('waits for asynchronous channel and signaling close on %s only once', async cause => {
  const r = await connectedOffer();
  r.pc.close.mockImplementation(() => {});
  const error = cause === 'error' ? '데이터 채널 오류' : '';
  if (error) r.channel.emit('error');
  r.session.close();
  r.session.close();
  r.channel.emit('error');
  expect(r.state()).toMatchObject({ phase: 'closing', local: '', error });
  expect(r.channel.close).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(1499);
  r.channel.readyState = 'closed';
  r.channel.emit('close');
  r.channel.emit('close');
  expect(r.pc.close).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(1499);
  expect(r.state().phase).toBe('closing');
  r.pc.connectionState = 'closed';
  r.pc.iceConnectionState = 'disconnected';
  r.pc.signalingState = 'closed';
  r.pc.emit('signalingstatechange');
  r.pc.emit('signalingstatechange');
  r.session.close();
  expect(r.state()).toMatchObject({ phase: error ? 'error' : 'closed', error,
    peer: 'closed', ice: 'disconnected', finalSignaling: 'closed', channel: 'closed' });
  expect(r.reports.filter(s => s.finalSignaling)).toHaveLength(1);
  expect(r.pc.active() || r.channel.active()).toBe(false);
  expect(jest.getTimerCount()).toBe(0);
});

it('preserves the original failure across both close timeouts and ignores late events', async () => {
  const r = await connectedOffer();
  r.pc.close.mockImplementation(() => {});
  r.pc.iceConnectionState = 'failed';
  r.pc.emit('iceconnectionstatechange');
  const error = r.state().error;
  expect(error).toContain('연결 실패');
  jest.advanceTimersByTime(2999);
  expect(r.state()).toMatchObject({ phase: 'closing', error });
  jest.advanceTimersByTime(1);
  const final = r.state();
  expect(final).toMatchObject({ phase: 'error', error, ice: 'failed', channel: 'open', finalSignaling: 'stable' });
  r.pc.signalingState = 'closed';
  r.pc.emit('signalingstatechange');
  r.channel.emit('close');
  expect(r.state()).toBe(final);
  expect(r.pc.active() || r.channel.active()).toBe(false);
  expect(jest.getTimerCount()).toBe(0);
});
