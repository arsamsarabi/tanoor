import { expect, test } from 'bun:test';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { fakeApi, renderWithProviders } from '@/testing';
import { DataPage } from './DataPage';

test('Your data offers the export as a download link and says what is inside', async () => {
  fakeApi({ '/api/me/preferences': () => Response.json({ suitableForDiet: [], allergens: [] }) });
  renderWithProviders(<DataPage />);
  const link = await screen.findByRole('link', { name: 'Export my recipes' });
  expect(link.getAttribute('href')).toBe('/api/me/export');
  expect(link.hasAttribute('download')).toBe(true);
  expect(screen.getByRole('heading', { name: 'Export my recipes' })).toBeTruthy();
  expect(screen.getByText(/original photos/)).toBeTruthy();
});

test('the backup panel is not on Your data', async () => {
  fakeApi({ '/api/me/preferences': () => Response.json({ suitableForDiet: [], allergens: [] }) });
  renderWithProviders(<DataPage />);
  await screen.findByRole('link', { name: 'Export my recipes' });
  expect(screen.queryByText('Backup and restore')).toBeNull();
});

test('Your data can make a cookbook PDF of the whole library, with the chosen title', async () => {
  const fake = fakeApi({
    '/api/me/preferences': () => Response.json({ suitableForDiet: [], allergens: [] }),
    '/api/collections': () => Response.json([]),
    '/api/recipes': () => Response.json({ items: [], nextOffset: null }),
    '/api/me/cookbook': () =>
      new Response(new Uint8Array([37, 80, 68, 70]), {
        headers: { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="c.pdf"' },
      }),
  });
  const { createObjectURL, revokeObjectURL } = URL;
  const { click } = HTMLAnchorElement.prototype;
  URL.createObjectURL = (): string => 'blob:x';
  URL.revokeObjectURL = (): void => {};
  // happy-dom would navigate to the blob URL and tear the page down for the next test.
  HTMLAnchorElement.prototype.click = (): void => {};
  renderWithProviders(<DataPage />);
  const title = await screen.findByLabelText('Cookbook title');
  fireEvent.change(title, { target: { value: 'Winter' } });
  fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
  await waitFor(() => expect(fake.requests.some((r) => r.url.includes('/api/me/cookbook'))).toBe(true));
  const url = new URL(fake.requests.find((r) => r.url.includes('/api/me/cookbook'))?.url ?? '', 'http://x');
  expect(url.searchParams.get('title')).toBe('Winter');
  URL.createObjectURL = createObjectURL;
  URL.revokeObjectURL = revokeObjectURL;
  HTMLAnchorElement.prototype.click = click;
});
