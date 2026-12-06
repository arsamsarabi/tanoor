import { expect, test } from 'bun:test';
import { screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { renderWithProviders } from '@/testing';
import { useStashedSearchParam } from './use-stashed-search-param';

function Probe({ value }: { readonly value?: string | undefined }): ReactElement {
  return <p>{useStashedSearchParam('token', value) ?? 'none'}</p>;
}

test('a one-time token leaves the URL but stays available to the page', async () => {
  const { router } = renderWithProviders(<Probe value="secret" />, { route: '/x?token=secret&keep=1' });
  await waitFor(() => expect(router.state.location.search).not.toHaveProperty('token'));
  expect(router.state.location.search).toHaveProperty('keep');
  expect((await screen.findByText('secret')).textContent).toBe('secret');
});
