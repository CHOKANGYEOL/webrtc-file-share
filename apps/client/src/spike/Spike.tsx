import { useEffect, useRef, useState } from 'react';
import { Button, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { createPeer, unsetLimit } from './peer';
import { createSession, initial, signalLimit, type Snapshot } from './session';

function channelDetails(state: Snapshot) {
  if (state.channel !== 'open') return '';
  if (Platform.OS === 'android') {
    // PeerConnectionObserver.onDataChannel supplies constants for remote channels.
    return state.channelOrigin === 'local'
      ? ' · 생성 설정: reliable ordered'
      : ' · 순서·신뢰성 미확인 (브리지 기본값)';
  }
  return ' · reliable ordered';
}

const instructions = {
  idle: '모바일에서 Offer를 만들고 웹에 붙여 넣어 시작하세요.',
  gathering: 'ICE 후보를 수집하고 있습니다.',
  offer: 'Offer 전체를 상대에게 전달한 뒤 받은 Answer를 아래에 붙여 넣으세요.',
  answer: 'Answer 전체를 Offer를 만든 기기에 전달하세요.',
  connecting: '기기 간 연결을 기다리고 있습니다.',
  open: '상대가 보낸 데이터를 기다리고 있습니다.',
  matched: '수신한 256바이트가 모두 일치합니다. 상대 화면도 확인하세요.',
  closing: '채널과 Peer 종료를 확인하고 있습니다.',
  closed: '연결을 종료했습니다.',
  error: '실험이 중단됐습니다.',
};

export function Spike({ onExit }: { onExit: () => void }) {
  const [state, setState] = useState(initial);
  const [remote, setRemote] = useState('');
  const session = useRef<ReturnType<typeof createSession> | null>(null);
  const attempt = useRef(0);
  useEffect(() => () => {
    attempt.current++;
    session.current?.close();
  }, []);

  async function start(offer?: string) {
    if (session.current || state.phase !== 'idle') return;
    const id = ++attempt.current;
    setRemote('');
    setState({ ...initial, phase: 'gathering' });
    try {
      const pc = await createPeer();
      if (id !== attempt.current) return pc.close();
      session.current = createSession(pc, next => {
        if (id !== attempt.current) return;
        if (next.phase === 'error' || next.phase === 'closed') setRemote('');
        setState(next);
      }, unsetLimit);
      await session.current.start(offer);
    } catch {
      if (id === attempt.current) setState({ ...initial, phase: 'error',
        error: 'WebRTC를 시작할 수 없습니다. 브라우저 지원 여부 또는 네이티브 개발 빌드를 확인하세요.' });
    }
  }

  function apply() {
    if (state.phase === 'offer') {
      void session.current?.acceptAnswer(remote);
      setRemote('');
    } else {
      void start(remote);
    }
  }

  const idle = state.phase === 'idle';
  const finished = state.phase === 'closed' || state.phase === 'error';
  return (
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <View style={styles.panel}>
        <Text accessibilityRole="header" style={styles.title}>S1 · 바이너리 연결 실험</Text>
        <Text>같은 LAN에서 테스트하세요. 신호에는 네트워크 정보가 포함됩니다. 신뢰하는 기기끼리만 공유하세요.</Text>
        <View style={styles.metrics}>
          <Text>Peer {state.peer} · ICE {state.ice}</Text>
          {state.finalSignaling && <Text>종료 시 Signaling {state.finalSignaling}</Text>}
          <Text>DataChannel {state.channel}{channelDetails(state)}</Text>
          <Text>전송 요청 {state.sent} B · 수신 일치 {state.received} B</Text>
        </View>
        <Text accessibilityLiveRegion="polite" style={styles.status}>
          {state.error || instructions[state.phase]}
          {state.phase === 'closing' && state.error ? ' · ' + instructions.closing : ''}
        </Text>
        {idle && <Button title="Offer 만들기" onPress={() => void start()} />}
        {state.local !== '' && (
          <View>
            <Text>내 {state.phase === 'offer' ? 'Offer' : 'Answer'} · 전체 선택 후 복사</Text>
            <ScrollView style={styles.signal} nestedScrollEnabled>
              <Text accessibilityLabel="내 신호" selectable style={styles.signalText}>{state.local}</Text>
            </ScrollView>
          </View>
        )}
        {(idle || state.phase === 'offer') && (
          <View>
            <TextInput accessibilityLabel="상대 신호" style={styles.input} multiline
              placeholder={idle ? '상대 Offer JSON' : '상대 Answer JSON'}
              autoCorrect={false} autoCapitalize="none" spellCheck={false} maxLength={signalLimit}
              value={remote} onChangeText={setRemote} />
            <Button disabled={!remote.trim()} title={idle ? 'Answer 만들기' : 'Answer 적용'} onPress={apply} />
          </View>
        )}
        {finished ? (
          <Button title="다시 시작" onPress={() => {
            session.current = null;
            setRemote('');
            setState(initial);
          }} />
        ) : !idle && state.phase !== 'closing' && (
          <Button title="연결 종료" color="#a02727" onPress={() => {
            setRemote('');
            if (session.current) session.current.close();
            else {
              attempt.current++;
              setState(initial);
            }
          }} />
        )}
        <Button title="실험 나가기" onPress={onExit} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: 'center', padding: 20 },
  panel: { width: '100%', maxWidth: 540, gap: 16, backgroundColor: '#fff', padding: 20, borderRadius: 16 },
  title: { fontSize: 22, fontWeight: '700', color: '#152135' },
  status: { fontWeight: '600', lineHeight: 22, color: '#254dc4' },
  metrics: { gap: 6, backgroundColor: '#edf3ff', padding: 12, borderRadius: 8 },
  signal: { maxHeight: 132, backgroundColor: '#edf3ff', marginTop: 8 },
  signalText: { color: '#152135', fontSize: 13, padding: 8, userSelect: 'all' },
  input: { fontSize: 13, height: 104, borderColor: '#778399', borderWidth: 1,
    borderRadius: 8, padding: 8, marginVertical: 8, color: '#152135', textAlignVertical: 'top' },
});
