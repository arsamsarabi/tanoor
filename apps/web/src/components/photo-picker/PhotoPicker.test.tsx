import { expect, mock, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, useState } from 'react';
import { fakeApi, renderWithProviders } from '@/testing';

// The canvas export is the browser boundary happy-dom can't run: it returns a blob of the asked size.
let exportBytes = 2048;
const cropToBlob = mock(async (): Promise<Blob> => new Blob([new Uint8Array(exportBytes)], { type: 'image/webp' }));
mock.module('@/lib/photo', () => ({ cropToBlob }));
const { PhotoPicker } = await import('./PhotoPicker');

const ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const asset = (state: string, failure: string | null = null): Response =>
  Response.json({ id: ID, state, width: 800, height: 600, failure });

function Harness({ onChange }: { readonly onChange?: (id: string | null) => void }): ReactElement {
  const [value, setValue] = useState<string | null>(null);
  return (
    <PhotoPicker
      value={value}
      label="Choose a cover photo"
      alt="Soup"
      onChange={(id: string | null): void => {
        setValue(id);
        onChange?.(id);
      }}
    />
  );
}

const choose = async (): Promise<void> => {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('no file input');
  await userEvent.upload(input, new File([new Uint8Array(10)], 'soup.jpg', { type: 'image/jpeg' }));
};

test('choosing a photo opens the crop sheet with the 4:3 shape chosen; each shape sets the frame', async () => {
  fakeApi({});
  renderWithProviders(<Harness />);
  expect(await screen.findByRole('button', { name: 'Choose a cover photo' })).toBeTruthy();
  await choose();
  expect(await screen.findByRole('heading', { name: 'Crop the photo' })).toBeTruthy();
  expect((screen.getByRole('radio', { name: '4:3' }) as HTMLButtonElement).getAttribute('aria-checked')).toBe('true');
  const frame = (): string | null | undefined => document.querySelector('[data-aspect]')?.getAttribute('data-aspect');
  expect(frame()).toBe((4 / 3).toFixed(4));
  await userEvent.click(screen.getByRole('radio', { name: 'Square' }));
  expect(frame()).toBe('1.0000');
  await userEvent.click(screen.getByRole('radio', { name: 'Wide' }));
  expect(frame()).toBe((16 / 9).toFixed(4));
  expect(screen.getByRole('slider', { name: 'Zoom' })).toBeTruthy();
});

test('using the crop uploads one photo, says it is preparing, then shows it', async () => {
  let polls = 0;
  const fake = fakeApi({
    '/api/media': () =>
      Response.json({ id: ID, state: 'pending', width: 800, height: 600, failure: null }, { status: 201 }),
    [`/api/media/${ID}`]: () => asset(++polls > 1 ? 'ready' : 'pending'),
  });
  const changes: (string | null)[] = [];
  renderWithProviders(<Harness onChange={(id: string | null): number => changes.push(id)} />);
  await screen.findByRole('button', { name: 'Choose a cover photo' });
  await choose();
  await userEvent.click(await screen.findByRole('button', { name: 'Use photo' }));
  await waitFor(() => expect(changes).toEqual([ID]));
  const uploads = fake.requests.filter((r) => r.method === 'POST');
  expect(uploads).toHaveLength(1);
  expect((await uploads[0]?.formData())?.get('file')).toBeInstanceOf(File);
  expect(await screen.findByText('Preparing the photo…')).toBeTruthy();
  expect(await screen.findByRole('img', { name: 'Soup' })).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Preparing the photo…')).toBeNull(), { timeout: 9000 });
  expect(screen.getByRole('button', { name: 'Remove photo' })).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Remove photo' }));
  expect(changes).toEqual([ID, null]);
  // Waits out one real 1.5 s poll, which can pass bun's 5 s default on a slow CI runner.
}, 15_000);

test('a photo that failed to process shows why and offers another', async () => {
  fakeApi({
    '/api/media': () =>
      Response.json({ id: ID, state: 'pending', width: 8, height: 6, failure: null }, { status: 201 }),
    [`/api/media/${ID}`]: () => asset('failed', "This photo couldn't be processed. Try uploading it again."),
  });
  renderWithProviders(<Harness />);
  await screen.findByRole('button', { name: 'Choose a cover photo' });
  await choose();
  await userEvent.click(await screen.findByRole('button', { name: 'Use photo' }));
  expect((await screen.findByRole('alert')).textContent).toBe(
    "This photo couldn't be processed. Try uploading it again.",
  );
  await userEvent.click(screen.getByRole('button', { name: 'Choose another' }));
  expect(await screen.findByRole('button', { name: 'Choose a cover photo' })).toBeTruthy();
});

test('a crop over the upload limit is refused before anything is sent', async () => {
  exportBytes = 10 * 1024 * 1024 + 1;
  const fake = fakeApi({});
  renderWithProviders(<Harness />);
  await screen.findByRole('button', { name: 'Choose a cover photo' });
  await choose();
  await userEvent.click(await screen.findByRole('button', { name: 'Use photo' }));
  expect((await screen.findByRole('alert')).textContent).toBe(
    'That photo is over 10 MB after cropping. Crop it smaller or choose another.',
  );
  expect(fake.requests.filter((r) => r.method === 'POST')).toHaveLength(0);
  exportBytes = 2048;
});
