import { act, fireEvent, render, screen } from '@testing-library/react-native';
import Home from '../src/app/index';
import { createPeer } from '../src/spike/peer';

jest.mock('../src/spike/peer', () => ({
  createPeer: jest.fn(() => ({
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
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
