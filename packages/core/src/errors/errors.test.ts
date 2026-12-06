import { expect, test } from 'bun:test';
import { ConflictError, NotFoundError, ValidationError } from '.';

test('errors keep their message and differ by class', () => {
  const errors = [new NotFoundError('gone'), new ValidationError('bad'), new ConflictError('stale')];
  expect(errors.map((e) => e.message)).toEqual(['gone', 'bad', 'stale']);
  expect(errors[0]).toBeInstanceOf(NotFoundError);
  expect(errors[0]).not.toBeInstanceOf(ValidationError);
  expect(errors[1]).not.toBeInstanceOf(ConflictError);
  expect(errors.every((e) => e instanceof Error)).toBe(true);
});
