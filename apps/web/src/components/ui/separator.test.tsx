import { expect, test } from 'bun:test';
import { render } from '@testing-library/react';
import { Separator } from './separator';

// The size classes use shadcn's data-horizontal / data-vertical variants (shadcn/tailwind.css), which match the
// data-orientation Radix sets. Without that attribute the line has no height and disappears.
test('a separator carries the orientation its size classes key on', () => {
  const { container } = render(
    <>
      <Separator />
      <Separator orientation="vertical" />
    </>,
  );
  const [horizontal, vertical] = Array.from(container.querySelectorAll('[data-slot="separator"]'));
  expect(horizontal?.getAttribute('data-orientation')).toBe('horizontal');
  expect(horizontal?.className).toContain('data-horizontal:h-px');
  expect(vertical?.getAttribute('data-orientation')).toBe('vertical');
  expect(vertical?.className).toContain('data-vertical:w-px');
});
