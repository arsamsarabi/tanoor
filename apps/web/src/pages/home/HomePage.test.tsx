import { expect, test } from 'bun:test';
import { render, screen } from '@testing-library/react';
import '@/lib/i18n';
import { HomePage } from './HomePage';

test('shows the app name and tagline in English', () => {
  render(<HomePage />);
  expect(screen.getByRole('heading', { level: 1, name: 'Tanoor' })).toBeDefined();
  expect(screen.getByText('Your recipes, ready to cook.')).toBeDefined();
});
