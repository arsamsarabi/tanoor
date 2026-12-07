import { expect, test } from 'bun:test';
import { cn } from './utils';

test('the type tokens merge as font sizes, not colours', () => {
  expect(cn('text-small', 'text-muted-foreground')).toBe('text-small text-muted-foreground');
  expect(cn('text-destructive', 'text-body')).toBe('text-destructive text-body');
  expect(cn('text-sm', 'text-title')).toBe('text-title');
});

test('shadow-float is a shadow size, kept beside a shadow colour', () => {
  expect(cn('shadow-float', 'shadow-destructive')).toBe('shadow-float shadow-destructive');
  expect(cn('shadow-lg', 'shadow-float')).toBe('shadow-float');
});
