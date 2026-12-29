import { fireEvent, render, screen } from '@testing-library/react-native';
import Home from '../src/app/index';

afterEach(() => {
  jest.restoreAllMocks();
});

it('checks only on request and can recover from an unreachable API', async () => {
  const request = jest.spyOn(globalThis, 'fetch')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(new Response('{"status":"ok"}'));

  await render(<Home />);
  expect(request).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: '연결 확인' }));
  expect(request).toHaveBeenCalledWith(expect.stringMatching(/\/health$/), expect.any(Object));
  expect(await screen.findByText(/다시 시도하세요/)).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: '다시 확인' }));
  expect(await screen.findByText(/정상적으로 응답했습니다/)).toBeOnTheScreen();
  expect(request).toHaveBeenCalledTimes(2);
});

it.each([[503, 'ok'], [200, 'unavailable']] as const)(
  'rejects an unhealthy HTTP %i response with status %s',
  async (status, value) => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ status: value }), { status }),
    );
    await render(<Home />);
    await fireEvent.press(screen.getByRole('button', { name: '연결 확인' }));
    expect(await screen.findByText(/다시 시도하세요/)).toBeOnTheScreen();
  },
);
