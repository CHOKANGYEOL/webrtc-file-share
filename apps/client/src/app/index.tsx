import { useState } from 'react';
import { Button, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Spike } from '../spike/Spike';

const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const messages = {
  idle: '로컬 API 서버가 응답하는지 확인해 보세요.',
  checking: '서버 응답을 기다리고 있습니다.',
  ready: 'API 서버가 정상적으로 응답했습니다.',
  error: '서버 실행 상태와 주소를 확인한 뒤 다시 시도하세요.',
};

export default function Home() {
  const [experiment, setExperiment] = useState(false);
  const [status, setStatus] = useState<keyof typeof messages>('idle');
  const checking = status === 'checking';

  async function checkHealth() {
    setStatus('checking');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(apiUrl + '/health', { signal: controller.signal });
      const body: unknown = response.ok ? await response.json() : null;
      const healthy = typeof body === 'object' && body !== null &&
        'status' in body && body.status === 'ok';
      setStatus(healthy ? 'ready' : 'error');
    } catch {
      setStatus('error');
    } finally {
      clearTimeout(timeout);
    }
  }

  if (experiment) {
    return <SafeAreaView style={styles.page}><Spike onExit={() => setExperiment(false)} /></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.center}>
        <View style={styles.panel}>
          <Text style={styles.brand}>WebRTC File Share</Text>
          <Text accessibilityRole="header" style={styles.title}>서버 연결 확인</Text>
          <Text accessibilityLiveRegion="polite" style={styles.message}>{messages[status]}</Text>
          <Pressable
            accessibilityRole="button"
            disabled={checking}
            onPress={checkHealth}
            style={({ pressed }) => [styles.button, (pressed || checking) && styles.dim]}
          >
            <Text style={styles.label}>
              {checking ? '확인 중…' : status === 'idle' ? '연결 확인' : '다시 확인'}
            </Text>
          </Pressable>
          <Text style={styles.note}>개발용 화면입니다. 파일 전송은 아직 지원하지 않습니다.</Text>
          <Button title="S1 연결 실험 열기" onPress={() => setExperiment(true)} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f3f6fa' },
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  panel: { width: '100%', maxWidth: 440, padding: 28, borderRadius: 20, backgroundColor: '#fff' },
  brand: { color: '#2753cf', fontSize: 15, fontWeight: '700' },
  title: { color: '#152135', fontSize: 28, fontWeight: '700', marginTop: 16 },
  message: { color: '#394c61', fontSize: 16, lineHeight: 24, marginTop: 12 },
  button: { alignItems: 'center', backgroundColor: '#254dc4', padding: 16, borderRadius: 12, marginTop: 24 },
  dim: { opacity: 0.75 },
  label: { color: '#fff', fontSize: 16, fontWeight: '600' },
  note: { color: '#52637a', fontSize: 13, lineHeight: 20, marginTop: 16 },
});
