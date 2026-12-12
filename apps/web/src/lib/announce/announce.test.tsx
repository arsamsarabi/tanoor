import { expect, test } from 'bun:test';
import { act, render, screen } from '@testing-library/react';
import { announce, LiveRegion } from './announce';

test('announces text in a polite status region, even the same text twice', () => {
  render(<LiveRegion />);
  act(() => announce('Added to favourites.'));
  expect(screen.getByTestId('live-region').textContent).toBe('Added to favourites.');
  act(() => announce('Added to favourites.'));
  expect(screen.getByTestId('live-region').textContent?.replace('​', '')).toBe('Added to favourites.');
  expect(screen.getByTestId('live-region').getAttribute('aria-live')).toBe('polite');
});
