import { expect, test } from 'bun:test';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeApi, renderWithProviders } from '@/testing';
import { ImportSection } from './ImportSection';

const file = new File([new Uint8Array([1, 2, 3])], 'tanoor-export.tar.gz', { type: 'application/gzip' });
const result = {
  recipes: {
    added: [],
    updated: [],
    skipped: [{ id: null, name: 'Broken soup', reason: 'unreadable' }],
  },
  shoppingLists: { added: ['Saturday'], skipped: [] },
  meals: {
    added: 2,
    alreadyThere: 0,
    namedOnly: 1,
    skipped: [{ name: 'Curry', startDate: '2027-01-04', reason: 'dayFull' }],
  },
  photosLeftOut: 1,
  versionsLeftOut: 0,
  labelsLeftOut: 0,
};

test('a chosen file is imported with the update option, and the result lists what was left', async () => {
  const fake = fakeApi({ '/api/me/import': () => Response.json(result) });
  renderWithProviders(<ImportSection />);
  const user = userEvent.setup();
  const submit = await screen.findByRole('button', { name: 'Import' });
  expect(submit.hasAttribute('disabled')).toBe(true);
  await user.upload(screen.getByLabelText('Export file'), file);
  await user.click(screen.getByRole('checkbox', { name: 'Update recipes that changed' }));
  await user.click(submit);
  expect(await screen.findByText('0 added, 0 updated, 1 left as they were.')).toBeTruthy();
  expect(screen.getByText('Broken soup')).toBeTruthy();
  expect(screen.getByText('Saturday')).toBeTruthy();
  expect(screen.getByText('Photos left out: 1')).toBeTruthy();
  expect(screen.getByText('Meals added to your plan: 2')).toBeTruthy();
  expect(screen.getByText('Curry (2027-01-04)')).toBeTruthy();
  const req = fake.requests[0];
  expect([req?.method, new URL(req?.url ?? '').search]).toEqual(['POST', '?updateChanged=true']);
});

test("a refusal shows the server's message", async () => {
  fakeApi({ '/api/me/import': () => Response.json({ error: 'This is not a Tanoor export.' }, { status: 400 }) });
  renderWithProviders(<ImportSection />);
  const user = userEvent.setup();
  await user.upload(await screen.findByLabelText('Export file'), file);
  await user.click(screen.getByRole('button', { name: 'Import' }));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.getByRole('alert').textContent).toContain('This is not a Tanoor export.');
});
