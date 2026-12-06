import { expect, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, instanceBody, jsonError, renderWithProviders, signedOut } from '@/testing';
import { ForgotPasswordPage } from './ForgotPasswordPage';
import { ResetPasswordPage } from './ResetPasswordPage';
import { VerifyEmailPage } from './VerifyEmailPage';

const base = {
  '/api/instance': () => Response.json(instanceBody()),
  '/api/auth/get-session': signedOut,
};

test('forgot sends the email and shows the same message whatever the address', async () => {
  const api = fakeApi({ ...base, '/api/auth/request-password-reset': () => Response.json({ status: true }) });
  renderWithProviders(<ForgotPasswordPage />);
  await userEvent.type(await screen.findByLabelText('Email'), 'ada@example.com');
  await userEvent.click(screen.getByRole('button', { name: 'Send link' }));
  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toContain('If ada@example.com has an account here'),
  );
  const sent = api.requests.find((r) => r.url.endsWith('/request-password-reset'));
  expect(await sent?.json()).toEqual({ email: 'ada@example.com', redirectTo: '/reset-password' });
});

test('forgot shows a failure as an alert', async () => {
  fakeApi({ ...base, '/api/auth/request-password-reset': () => jsonError(429, 'Too many requests') });
  renderWithProviders(<ForgotPasswordPage />);
  await userEvent.type(await screen.findByLabelText('Email'), 'ada@example.com');
  await userEvent.click(screen.getByRole('button', { name: 'Send link' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Too many requests');
});

test('reset with a token saves the password and says sessions were signed out', async () => {
  const api = fakeApi({ ...base, '/api/auth/reset-password': () => Response.json({ status: true }) });
  renderWithProviders(<ResetPasswordPage token="abc" />);
  await userEvent.type(await screen.findByLabelText('New password'), 'a brand new password');
  await userEvent.click(screen.getByRole('button', { name: 'Save password' }));
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('signed out everywhere'));
  const sent = api.requests.find((r) => r.url.endsWith('/reset-password'));
  expect(await sent?.json()).toEqual({ token: 'abc', newPassword: 'a brand new password' });
});

test('reset without a token, or with an error, shows the bad-link message and a way to ask again', async () => {
  for (const props of [{}, { token: 'abc', error: 'INVALID_TOKEN' }]) {
    fakeApi(base);
    const { unmount } = renderWithProviders(<ResetPasswordPage {...props} />);
    expect((await screen.findByRole('alert')).textContent).toContain('expired or has already been used');
    expect(screen.getByRole('link', { name: 'Ask for a new link' }).getAttribute('href')).toBe('/forgot-password');
    unmount();
  }
});

test('verify-email with an error shows the bad-link message; without one shows confirmed and Continue', async () => {
  fakeApi(base);
  const bad = renderWithProviders(<VerifyEmailPage error="invalid_token" />);
  expect((await screen.findByRole('alert')).textContent).toContain('expired or has already been used');
  bad.unmount();
  renderWithProviders(<VerifyEmailPage />);
  expect((await screen.findByRole('status')).textContent).toContain('Email confirmed');
  expect(screen.getByRole('link', { name: 'Continue' }).getAttribute('href')).toBe('/');
});
