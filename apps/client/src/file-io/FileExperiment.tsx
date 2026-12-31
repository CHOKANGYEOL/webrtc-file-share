import { useEffect, useSyncExternalStore, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Button, ScrollView, StyleSheet, Text, View } from 'react-native';
import { runExperiment, type ExperimentResult, type Progress } from './experiment';
import { createWorkspace } from './platform';
import { pendingSaf, SAF_LIMIT, subscribeSaf } from './safCleanup';
import type { ExportResult } from './storage';

const KIB = 1024;
const MIB = 1024 * KIB;
const sizes = [10, 100];
const chunkSizes = [64, 256, 1024];
const stageNames = { generate: '원본 생성', copy: '부분 읽기·쓰기', verify: '저장 파일 재검증' };
const exportMessages: Record<ExportResult, string> = {
  'download-requested': '다운로드를 요청했습니다. 브라우저 다운로드에서 확인하세요.',
  saved: '선택한 폴더에 저장했습니다.',
  'share-sheet-closed': '공유 화면이 닫혔습니다. Files에서 저장 결과를 확인하세요.',
};

export type PendingCleanup = { retry: () => Promise<void>; message: string };
const cleanupLimit = 2;
type Props = {
  onExit: () => void;
  pending: PendingCleanup[];
  setPending: Dispatch<SetStateAction<PendingCleanup[]>>;
};

export function FileExperiment({ onExit, pending, setPending }: Props) {
  const external = useSyncExternalStore(subscribeSaf, pendingSaf);
  const [needsCleanup, setNeedsCleanup] = useState(false);
  const [size, setSize] = useState(10);
  const [chunk, setChunk] = useState(256);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Progress>();
  const [result, setResult] = useState<ExperimentResult>();
  const [error, setError] = useState<string>();
  const [exportStatus, setExportStatus] = useState<string>();
  const [exportFailed, setExportFailed] = useState(false);
  const workspaceResult = useRef<ExperimentResult>(undefined);
  const operation = useRef<AbortController>(undefined);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      operation.current?.abort();
      if (!operation.current) {
        workspaceResult.current?.workspace.dispose().catch(reportCleanupError);
      }
    };
  }, []);

  async function perform(task: (signal: AbortSignal) => Promise<void>) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true);
    setError(undefined);
    try {
      await task(controller.signal);
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      operation.current = undefined;
      if (mounted.current) {
        setBusy(false);
      } else {
        await workspaceResult.current?.workspace.dispose().catch(reportCleanupError);
      }
    }
  }

  async function openWorkspace() {
    const workspace = await createWorkspace();
    const retry = () => workspace.dispose();
    return {
      source: workspace.source,
      result: workspace.result,
      removeSource: workspace.removeSource,
      exportResult: workspace.exportResult,
      get snapshotCleanup() { return workspace.snapshotCleanup; },
      async dispose() {
        try {
          await retry();
        } catch (cause) {
          const message = cause instanceof Error ? cause.message : String(cause);
          setPending(items => [...items, { retry, message }]);
          throw cause;
        }
      },
    };
  }

  async function retryCleanup() {
    for (const item of pending) {
      try {
        await item.retry();
        setPending(items => items.filter(entry => entry !== item));
      } catch (cause) {
        if (mounted.current) setError(cause instanceof Error ? cause.message : String(cause));
      }
    }
  }

  async function discard() {
    const previous = workspaceResult.current;
    workspaceResult.current = undefined;
    if (mounted.current) {
      setNeedsCleanup(false);
      setResult(undefined);
      setProgress(undefined);
      setExportStatus(undefined);
      setExportFailed(false);
    }
    try {
      await previous?.workspace.dispose();
      return pending.length;
    } catch {
      // openWorkspace retained only the cleanup action and its error for retry.
      return pending.length + 1;
    }
  }

  function start() {
    return perform(async signal => {
      if (await discard() >= cleanupLimit) return;
      const completed = await runExperiment(openWorkspace, size * MIB, chunk * KIB,
        next => { if (mounted.current) setProgress(next); }, signal);
      workspaceResult.current = completed;
      if (mounted.current) setResult(completed);
    });
  }

  function exportResult() {
    return perform(async signal => {
      const current = workspaceResult.current;
      if (!current || current.workspace.snapshotCleanup || pendingSaf().length >= SAF_LIMIT) return;
      setExportStatus('내보낼 파일을 다시 검증하고 있습니다.');
      try {
        const status = await current.workspace.exportResult({ ...current, signal });
        if (mounted.current) {
          setExportFailed(false);
          setExportStatus(exportMessages[status]);
        }
      } catch (cause) {
        if (mounted.current) {
          setExportFailed(true);
          setExportStatus(undefined);
        }
        throw cause;
      } finally {
        if (mounted.current) setNeedsCleanup(Boolean(current.workspace.snapshotCleanup));
      }
    });
  }

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.panel}>
        <Text accessibilityRole="header" style={styles.title}>S2 파일 I/O 실험</Text>
        <Text>파일 크기 · {size} MiB</Text>
        <View style={styles.controls}>
          {sizes.map(value => <Button key={value} title={`${value} MiB`} disabled={busy} onPress={() => setSize(value)} />)}
        </View>
        <Text>청크 크기 · {chunk} KiB</Text>
        <View style={styles.controls}>
          {chunkSizes.map(value => <Button key={value} title={`${value} KiB`} disabled={busy} onPress={() => setChunk(value)} />)}
        </View>
        {external.map((item, index) => <View key={item.name}>
          <Text accessibilityRole="alert" style={styles.error}>
            SAF 정리 대기 {index + 1}/{external.length} · {item.name}
            {'\n'}자동 삭제하지 않습니다. 파일 앱에서 실패한 출력만 직접 정리한 뒤 같은 폴더를 선택하세요.
          </Text>
          <Button title={`SAF 정리 재시도 ${index + 1}`} disabled={busy} onPress={() => perform(item.retry)} />
        </View>)}
        {external.length >= SAF_LIMIT && <Text>SAF 정리 후 내보낼 수 있습니다.</Text>}
        {pending.length > 0 && <>
          <Text accessibilityRole="alert" style={styles.error}>
            임시 파일 정리 실패 {pending.length}건 · {pending.map(item => item.message).join(', ')}
            {pending.length >= cleanupLimit && ' · 새 실험 전에 정리하세요.'}
          </Text>
          <Button title="정리 재시도" disabled={busy} onPress={() => perform(retryCleanup)} />
        </>}
        <Button title="파일 실험 실행" disabled={busy || pending.length >= cleanupLimit} onPress={start} />
        {progress && <Text testID="s2-progress" accessibilityLiveRegion="polite">
          {`${stageNames[progress.stage]} · ${progress.offset} / ${progress.size} B`}
        </Text>}
        {result && !exportFailed && <>
          <Text testID="s2-result" accessibilityLiveRegion="polite">
            {`저장 완료 · ${result.size} B · ${result.elapsedMs.toFixed(1)} ms · 청크 ${result.chunkBytes} B · 설계상 동시 처리 청크 상한 ${result.payloadLimitBytes} B`}
          </Text>
          <Text testID="s2-hash" selectable>{`SHA-256 일치 · ${result.resultHash}`}</Text>
        </>}
        {result && <Button title="검증 파일 내보내기" disabled={busy || needsCleanup || external.length >= SAF_LIMIT} onPress={() => { void exportResult(); }} />}
        {exportStatus && <Text testID="s2-export" accessibilityLiveRegion="polite">{exportStatus}</Text>}
        {needsCleanup && <>
          <Text accessibilityRole="alert" style={styles.error}>내부 임시 복사본 정리에 실패했습니다. 정리만 재시도하세요.</Text>
          <Button title="복사본 정리 재시도" disabled={busy} onPress={() => perform(async () => {
            await workspaceResult.current?.workspace.snapshotCleanup?.();
            if (mounted.current) setNeedsCleanup(false);
          })} />
        </>}
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <Button title="홈으로" disabled={busy} onPress={() => perform(async () => { await discard(); onExit(); })} />
      </View>
    </ScrollView>
  );
}

function reportCleanupError(error: unknown) {
  console.warn('S2 temporary storage cleanup failed', error);
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  panel: { width: '100%', maxWidth: 480, borderRadius: 20, padding: 24, gap: 12, backgroundColor: '#fff' },
  title: { color: '#152135', fontSize: 24, fontWeight: '700' },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  error: { color: '#9b2525' },
});
