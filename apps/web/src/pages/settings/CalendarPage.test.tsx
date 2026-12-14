import { expect, test } from 'bun:test';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, renderWithProviders } from '@/testing';
import { CalendarPage } from './CalendarPage';

const connections = {
  serverUrl: 'https://tanoor.example/dav/',
  username: 'ann@example.com',
  timeZone: 'Europe/London',
  appPasswords: [],
  feed: null,
};

test('the server address, user name and an off feed show; a new app password shows once', async () => {
  fakeApi({
    '/api/calendar-connections': () => Response.json(connections),
    '/api/calendar-connections/app-passwords': () => Response.json({ password: 'abcd-efgh' }, { status: 201 }),
  });
  renderWithProviders(<CalendarPage />);
  expect(((await screen.findByLabelText('Server address')) as HTMLInputElement).value).toBe(connections.serverUrl);
  expect((screen.getByLabelText('User name') as HTMLInputElement).value).toBe('ann@example.com');
  expect(screen.getByText('The link is off.')).toBeTruthy();
  expect(screen.queryByLabelText('New app password')).toBeNull();
  await userEvent.type(screen.getByLabelText('Name of the app or device'), 'Phone');
  await userEvent.click(screen.getByRole('button', { name: 'Create app password' }));
  expect(((await screen.findByLabelText('New app password')) as HTMLInputElement).value).toBe('abcd-efgh');
});
