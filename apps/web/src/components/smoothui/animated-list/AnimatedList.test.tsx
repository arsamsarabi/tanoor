import { expect, test } from 'bun:test';
import { render, screen } from '@testing-library/react';
import { AnimatedListItem } from '.';

test('the first eight items enter from hidden; later ones are shown at once, all as list items', () => {
  render(
    <ol>
      {Array.from({ length: 10 }, (_: unknown, i: number) => (
        <AnimatedListItem key={i} index={i}>
          {`Step ${i + 1}`}
        </AnimatedListItem>
      ))}
    </ol>,
  );
  const items = screen.getAllByRole('listitem');
  expect(items).toHaveLength(10);
  expect(items[7]?.style.opacity).toBe('0');
  expect(items[8]?.style.opacity).toBe('1');
});
