import { pendingSaf, trackSaf } from '../src/file-io/safCleanup';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import Home from '../src/app/index';
import { runExperiment } from '../src/file-io/experiment';
import { createWorkspace } from '../src/file-io/platform';
import type { Workspace } from '../src/file-io/storage';

jest.mock('../src/file-io/platform', () => ({ createWorkspace: jest.fn() }));
jest.mock('../src/file-io/experiment', () => ({ runExperiment: jest.fn() }));

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const open = () => press('S2 파일 실험 열기');
const run = () => press('파일 실험 실행');

function queueWorkspace() {
  const file = { openSource: jest.fn(), openSink: jest.fn() };
  const workspace = {
    source: file, result: file, removeSource: jest.fn(),
    snapshotCleanup: undefined as Workspace['snapshotCleanup'],
    exportResult: jest.fn<ReturnType<Workspace['exportResult']>, Parameters<Workspace['exportResult']>>()
      .mockResolvedValue('saved'),
    dispose: jest.fn(async () => {}),
  };
  jest.mocked(createWorkspace).mockResolvedValueOnce(workspace);
  return workspace;
}

beforeEach(async () => {
  jest.resetAllMocks();
  jest.mocked(runExperiment).mockImplementation(async (create, size, chunkBytes) => ({
    size, chunkBytes, payloadLimitBytes: chunkBytes, elapsedMs: 1,
    sourceHash: 'fixture', resultHash: 'fixture', workspace: await create(),
  }));
  await render(<Home />);
  await open();
});

it('cleans the old result on restart, uses only the new result, and cleans that on home', async () => {
  const first = queueWorkspace();
  const second = queueWorkspace();
  await run();
  expect(screen.getByTestId('s2-result')).toHaveTextContent(/설계상 동시 처리 청크 상한 262144 B/);
  await run();
  expect(first.dispose).toHaveBeenCalledTimes(1);
  await press('검증 파일 내보내기');
  expect(first.exportResult).not.toHaveBeenCalled();
  expect(second.exportResult).toHaveBeenCalledWith(expect.objectContaining({ resultHash: 'fixture', size: 10485760 }));
  await press('홈으로');
  expect(second.dispose).toHaveBeenCalledTimes(1);
  expect(screen.getByText('서버 연결 확인')).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('recovers from a transient failure across home and retries only the pending workspace', async () => {
  const first = queueWorkspace();
  first.dispose.mockRejectedValueOnce(new Error('busy'));
  await run();
  await press('홈으로');
  expect(screen.getByText('서버 연결 확인')).toBeOnTheScreen();
  expect(screen.getByRole('alert')).toHaveTextContent(/정리 실패/);
  await open();
  expect(screen.queryByTestId('s2-result')).toBeNull();
  expect(screen.getByRole('alert')).toHaveTextContent(/busy/);
  await press('정리 재시도');
  expect(first.dispose).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole('alert')).toBeNull();
  const next = queueWorkspace();
  await run();
  await press('홈으로');
  expect(next.dispose).toHaveBeenCalledTimes(1);
});

it('isolates a persistent deletion failure, bounds pending workspaces and still permits exit', async () => {
  const first = queueWorkspace();
  const second = queueWorkspace();
  first.dispose.mockRejectedValue(new Error('denied'));
  second.dispose.mockRejectedValue(new Error('quota'));
  await run();
  await run();
  expect(screen.getByRole('alert')).toHaveTextContent(/denied/);
  await press('검증 파일 내보내기');
  expect(first.exportResult).not.toHaveBeenCalled();
  expect(second.exportResult).toHaveBeenCalledTimes(1);
  await run();
  expect(createWorkspace).toHaveBeenCalledTimes(2);
  expect(screen.queryByTestId('s2-result')).toBeNull();
  expect(screen.queryByTestId('s2-export')).toBeNull();
  expect(screen.getByRole('button', { name: '파일 실험 실행' })).toBeDisabled();
  await press('정리 재시도');
  expect(first.dispose).toHaveBeenCalledTimes(2);
  expect(second.dispose).toHaveBeenCalledTimes(2);
  await press('홈으로');
  expect(screen.getByText('서버 연결 확인')).toBeOnTheScreen();
  await open();
  expect(screen.getByRole('alert')).toHaveTextContent(/2건/);
  first.dispose.mockResolvedValue(undefined);
  await press('정리 재시도');
  expect(screen.getByRole('button', { name: '파일 실험 실행' })).toBeEnabled();
});

it('removes stale success indicators on failed revalidation and cleans up on unmount', async () => {
  const workspace = queueWorkspace();
  await run();
  await press('검증 파일 내보내기');
  expect(screen.getByTestId('s2-export')).toHaveTextContent('선택한 폴더에 저장했습니다.');
  workspace.exportResult.mockRejectedValueOnce(new Error('Export SHA-256 mismatch'));
  await press('검증 파일 내보내기');
  expect(screen.getByRole('alert')).toHaveTextContent('Export SHA-256 mismatch');
  expect(screen.queryByTestId('s2-result')).toBeNull();
  expect(screen.queryByTestId('s2-export')).toBeNull();
  expect(screen.queryByTestId('s2-hash')).toBeNull();
  await screen.unmount();
  await waitFor(() => expect(workspace.dispose).toHaveBeenCalledTimes(1));
});

it('preserves the saved state through cleanup errors and retries no handoff', async () => {
  const workspace = queueWorkspace();
  const cleanup = jest.fn(async () => { workspace.snapshotCleanup = undefined; })
    .mockRejectedValueOnce(new Error('locked'));
  workspace.exportResult.mockImplementationOnce(async () => {
    workspace.snapshotCleanup = cleanup;
    return 'saved';
  });
  await run();
  await press('검증 파일 내보내기');
  expect(screen.getByRole('alert')).toHaveTextContent(/내부 임시 복사본/);
  expect(screen.getByRole('button', { name: '검증 파일 내보내기' })).toBeDisabled();
  expect(screen.getByTestId('s2-result')).toBeOnTheScreen();
  await press('복사본 정리 재시도');
  expect(screen.getByText('locked')).toBeOnTheScreen();
  expect(screen.getByTestId('s2-export')).toHaveTextContent('선택한 폴더에 저장했습니다.');
  await press('복사본 정리 재시도');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByTestId('s2-export')).toHaveTextContent('선택한 폴더에 저장했습니다.');
  expect(workspace.exportResult).toHaveBeenCalledTimes(1);
  expect(cleanup).toHaveBeenCalledTimes(2);
});

it('retains independent SAF retries across home without blocking sandbox cleanup or new experiments', async () => {
  const first = queueWorkspace();
  const second = queueWorkspace();
  const retry = jest.fn(async () => {}).mockRejectedValueOnce(new Error('permission denied'));
  const fail = async () => { throw new Error('partial'); };
  first.exportResult.mockImplementationOnce(async () => {
    await trackSaf('one.bin', fail, retry);
    return 'saved';
  }).mockImplementationOnce(async () => {
    await trackSaf('two.bin', fail, retry);
    return 'saved';
  });
  await run();
  await press('검증 파일 내보내기');
  await press('검증 파일 내보내기');
  expect(screen.getByRole('button', { name: '검증 파일 내보내기' })).toBeDisabled();
  await press('홈으로');
  expect(first.dispose).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('alert')).toHaveTextContent(/SAF 정리 대기 2건/);
  await open();
  await run();
  expect(screen.getByRole('button', { name: '검증 파일 내보내기' })).toBeDisabled();
  await press('SAF 정리 재시도 1');
  expect(screen.getByText('permission denied')).toBeOnTheScreen();
  expect(screen.getByText(/one.bin/)).toBeOnTheScreen();
  await press('SAF 정리 재시도 1');
  expect(screen.queryByText(/one.bin/)).toBeNull();
  expect(screen.getByText(/two.bin/)).toBeOnTheScreen();
  await press('검증 파일 내보내기');
  expect(second.exportResult).toHaveBeenCalledTimes(1);
  await press('SAF 정리 재시도 1');
  expect(pendingSaf()).toHaveLength(0);
  expect(screen.queryByRole('alert')).toBeNull();
});

it('defers disposal on unmount until the outstanding export settles and retains late SAF failure', async () => {
  const workspace = queueWorkspace();
  let reject!: (cause: Error) => void;
  const writing = new Promise<void>((_, fail) => { reject = fail; });
  workspace.exportResult.mockImplementationOnce(async () => {
    await trackSaf('late.bin', () => writing, async () => {});
    return 'saved';
  });
  await run();
  await press('검증 파일 내보내기');
  expect(screen.getByRole('button', { name: '홈으로' })).toBeDisabled();
  await screen.unmount();
  expect(workspace.exportResult.mock.calls[0]![0].signal?.aborted).toBe(true);
  expect(workspace.dispose).not.toHaveBeenCalled();
  reject(new Error('cancelled'));
  await waitFor(() => expect(workspace.dispose).toHaveBeenCalledTimes(1));
  await render(<Home />);
  expect(screen.getByRole('alert')).toHaveTextContent(/SAF 정리 대기 1건/);
  await open();
  await press('SAF 정리 재시도 1');
  expect(screen.queryByRole('alert')).toBeNull();
});
