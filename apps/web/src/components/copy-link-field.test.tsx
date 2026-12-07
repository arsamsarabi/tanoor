import { afterEach, expect, test } from 'bun:test';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/lib/i18n';
import { CopyLinkField } from './copy-link-field';

const URL_ = 'https://tanoor.example/recipes/1';
const realClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
afterEach(() => {
  if (realClipboard) Object.defineProperty(navigator, 'clipboard', realClipboard);
});
const stubClipboard = (writeText: (s: string) => Promise<void>): void => {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
};

test('copies the link; the status line announces it while the button name stays Copy link', async () => {
  let copied = '';
  stubClipboard(async (s: string): Promise<void> => {
    copied = s;
  });
  render(<CopyLinkField url={URL_} label="Link to this recipe" />);
  const field = screen.getByRole('textbox', { name: 'Link to this recipe' }) as HTMLInputElement;
  expect(field.readOnly).toBe(true);
  expect(field.value).toBe(URL_);
  const button = screen.getByRole('button', { name: 'Copy link' });
  await userEvent.click(button);
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Link copied.'));
  expect(copied).toBe(URL_);
  expect(button.textContent).toBe('Copied');
  await waitFor(() => expect(button.textContent).toBe('Copy link'), { timeout: 3000 });
});

test('a clipboard failure says so and selects the link', async () => {
  stubClipboard(async (): Promise<void> => {
    throw new Error('denied');
  });
  render(<CopyLinkField url={URL_} label="Invite link" />);
  await userEvent.click(screen.getByRole('button', { name: 'Copy link' }));
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't copy automatically");
  expect(screen.getByRole('status').textContent).toBe('');
  const field = screen.getByRole('textbox', { name: 'Invite link' }) as HTMLInputElement;
  expect([field.selectionStart, field.selectionEnd]).toEqual([0, URL_.length]);
});
