import { expect, test } from 'bun:test';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/testing';
import { ConverterPage } from './ConverterPage';

const choose = async (label: string, option: string): Promise<void> => {
  await userEvent.click(screen.getByRole('combobox', { name: label }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
};

test('a universal conversion has no warning; an ingredient one is marked approximate and warns', async () => {
  renderWithProviders(<ConverterPage />, { route: '/convert' });
  const amount = await screen.findByLabelText('Amount');
  const result = screen.getByRole('status');
  expect(result.textContent).toContain('28.35 g');
  await userEvent.clear(amount);
  await userEvent.type(amount, '8');
  expect(result.textContent).toContain('226.8 g');
  expect(result.textContent).toContain('Exact for any ingredient');
  expect(screen.queryByRole('note')).toBeNull();

  await choose('What to convert', 'Volume: spoons and cups');
  await choose('What to convert', 'Weight and volume, by ingredient');
  expect(screen.getByRole('note').textContent).toContain('These are estimates');
  expect(result.textContent).toContain('≈ about 125 g');
  expect(result.textContent).toContain('Approximate');
  await choose('Ingredient', 'Honey');
  expect(result.textContent).toContain('336 g');

  await choose('What to convert', 'Temperature');
  expect(screen.queryByRole('note')).toBeNull();
  expect(result.textContent).toContain('356 °F');
});

test('an unreadable amount says what to type instead of a number', async () => {
  renderWithProviders(<ConverterPage />, { route: '/convert' });
  const amount = await screen.findByLabelText('Amount');
  await userEvent.clear(amount);
  await userEvent.type(amount, 'lots');
  expect(amount.getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByRole('status').textContent).toContain('Enter an amount above zero');
});
