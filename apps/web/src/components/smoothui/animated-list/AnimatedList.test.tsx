import { expect, test } from 'bun:test';
import { render, screen } from '@testing-library/react';
import { AnimatedListItem } from '.';

test('the first eight items enter staggered by 50 ms; later ones are not animated; all are list items', () => {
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
  expect(items.every((li: HTMLElement) => li.tagName === 'LI')).toBe(true);
  expect(items[0]?.className).toContain('animate-in');
  expect(items[0]?.className).toContain('motion-reduce:animate-none');
  expect(items[1]?.style.animationDelay).toBe('50ms');
  expect(items[7]?.style.animationDelay).toBe('350ms');
  expect(items[8]?.className).not.toContain('animate-in');
  expect(items[8]?.style.animationDelay).toBe('');
});

test('animate={false} renders a plain list item, for views that change as you watch', () => {
  render(
    <ul>
      <AnimatedListItem index={0} animate={false}>
        Flour
      </AnimatedListItem>
    </ul>,
  );
  const item = screen.getByRole('listitem');
  expect(item.className).not.toContain('animate-in');
  expect(item.style.animationDelay).toBe('');
});
