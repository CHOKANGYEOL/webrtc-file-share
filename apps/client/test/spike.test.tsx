import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import * as sessions from '../src/spike/session';
import Home from '../src/app/index';
import { createPeer } from '../src/spike/peer';

jest.mock('../src/spike/peer', () => ({
  createPeer: jest.fn(() => ({
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    signalingState: 'closed',
    close: jest.fn(),
  })),
  unsetLimit: -1,
}));

const press = async (name: string) => fireEvent.press(screen.getByRole('button', { name }));

it('rejects a bad offer, clears the signal and returns to the health screen', async () => {
  await render(<Home />);
  await press('S1 연결 실험 열기');
  expect(screen.getByRole('button', { name: 'Answer 만들기' })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('상대 신호'), 'bad-json');
  await press('Answer 만들기');
  expect(await screen.findByText(/Offer JSON을 확인하세요/)).toBeOnTheScreen();
  await press('다시 시작');
  expect(screen.getByLabelText('상대 신호')).toHaveDisplayValue('');
  await press('실험 나가기');
  expect(screen.getByRole('button', { name: '연결 확인' })).toBeOnTheScreen();
});

it('closes a late peer without starting negotiation on a reopened screen', async () => {
  const pending = Promise.withResolvers<Awaited<ReturnType<typeof createPeer>>>();
  const peer = await createPeer();
  jest.mocked(createPeer).mockReturnValueOnce(pending.promise);
  await render(<Home />);
  await press('S1 연결 실험 열기');
  await press('Offer 만들기');
  await press('실험 나가기');
  await press('S1 연결 실험 열기');
  await fireEvent.changeText(screen.getByLabelText('상대 신호'), 'new attempt');
  await act(async () => {
    pending.resolve(peer);
    await pending.promise;
  });
  expect(peer.close).toHaveBeenCalledTimes(1);
  expect(peer.addEventListener).not.toHaveBeenCalled();
  expect(screen.getByLabelText('상대 신호')).toHaveDisplayValue('new attempt');
  expect(screen.getByRole('button', { name: 'Offer 만들기' })).toBeEnabled();
});

it.each(['local', 'remote'] as const)('distinguishes Android %s channel evidence', async origin => {
  const platform = jest.replaceProperty(Platform, 'OS', 'android');
  const session = jest.spyOn(sessions, 'createSession').mockImplementationOnce((_pc, report) => ({
    start: async () => report({ ...sessions.initial, phase: 'open', channel: 'open', channelOrigin: origin }),
    acceptAnswer: jest.fn(),
    close: jest.fn(),
  }));
  try {
    await render(<Home />);
    await press('S1 연결 실험 열기');
    await press('OFFER 만들기');
    if (origin === 'local') {
      expect(screen.getByText('DataChannel open · 생성 설정: reliable ordered')).toBeOnTheScreen();
    } else {
      expect(screen.getByText('DataChannel open · 순서·신뢰성 미확인 (브리지 기본값)')).toBeOnTheScreen();
      expect(screen.queryByText(/reliable ordered/)).toBeNull();
    }
  } finally {
    session.mockRestore();
    platform.restore();
  }
});

it('shows the original error while closing and renders the confirmed native states', async () => {
  const pc = Object.assign(await createPeer(), {
    signalingState: 'stable', connectionState: 'new', iceConnectionState: 'new',
  });
  jest.mocked(createPeer).mockReturnValueOnce(pc);
  await render(<Home />);
  await press('S1 연결 실험 열기');
  await fireEvent.changeText(screen.getByLabelText('상대 신호'), 'broken');
  await press('Answer 만들기');
  expect(screen.getByText(/Offer JSON을 확인하세요.*종료를 확인/)).toBeOnTheScreen();
  expect(screen.queryByText(/종료 시 Signaling/)).toBeNull();
  expect(screen.queryByRole('button', { name: '다시 시작' })).toBeNull();
  const listener = jest.mocked(pc.addEventListener).mock.calls.find(([key]) => key === 'signalingstatechange');
  await act(async () => {
    pc.connectionState = 'closed';
    pc.iceConnectionState = 'disconnected';
    pc.signalingState = 'closed';
    listener![1]({});
  });
  expect(screen.getByText('Peer closed · ICE disconnected')).toBeOnTheScreen();
  expect(screen.getByText('종료 시 Signaling closed')).toBeOnTheScreen();
  expect(screen.getByText('ICE 후보가 포함된 Offer JSON을 확인하세요.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: '다시 시작' })).toBeEnabled();
});
