import { expect, test } from 'bun:test';
import {
  CONVERTER_CATEGORIES,
  converterLines,
  converterResult,
  converterStart,
  unitsFrom,
  unitsTo,
  withCategory,
  withFrom,
  withLine,
} from './converter';

const ok = (text: string | string[], approximate = false) => {
  const parts = [text].flat();
  return { status: 'ok', parts, plural: Number(parts.at(-1)) > 1, approximate } as const;
};

test('every offered pair of units converts, and only ingredient ones are approximate', () => {
  for (const category of CONVERTER_CATEGORIES) {
    for (const from of unitsFrom(category)) {
      for (const to of unitsTo(category, from)) {
        const result = converterResult({ ...converterStart(category), from, to });
        expect(result.status).toBe('ok');
        if (result.status === 'ok') expect(result.approximate).toBe(category === 'ingredient');
      }
    }
  }
});

test('universal results', () => {
  expect(converterResult(converterStart('volume'))).toEqual(ok('236.59'));
  expect(converterResult(converterStart('temperature'))).toEqual(ok('356'));
  expect(converterResult({ ...converterStart('temperature'), amount: '−18' })).toEqual(ok('-0.4'));
  expect(converterResult({ ...converterStart('temperature'), amount: '32', from: '°f', to: '°c' })).toEqual(ok('0'));
  expect(converterResult({ ...converterStart('weight'), amount: '1 1/2' })).toEqual(ok('42.52'));
  expect(converterResult({ ...converterStart('length'), amount: '8-9' })).toEqual(ok(['20.32', '22.86']));
});

test('an ingredient result is rounded as the estimate it is', () => {
  expect(converterResult(converterStart('ingredient'))).toEqual(ok('125', true));
  expect(converterResult({ ...converterStart('ingredient'), ingredient: 'honey' })).toEqual(ok('336', true));
});

test('a tiny result keeps its figures instead of reading as 0', () => {
  expect(converterResult({ ...converterStart('ingredient'), ingredient: 'salt', from: 'ml', to: 'lb' })).toEqual(
    ok('0.0026', true),
  );
  expect(converterResult({ ...converterStart('liquid'), from: 'ml', to: 'gal' })).toEqual(ok('0.0002642'));
});

test('keyboard spellings of a number are read', () => {
  const weight = (amount: string) => converterResult({ ...converterStart('weight'), from: 'g', to: 'g', amount });
  for (const [typed, read] of [
    ['.5', '0.5'],
    ['1.', '1'],
    ['1,5', '1.5'],
    [',5', '0.5'],
  ] as const) {
    expect(weight(typed)).toEqual(ok(read));
  }
  expect(weight('1,500')).toEqual({ status: 'invalid' });
  expect(converterResult({ ...converterStart('temperature'), amount: '–18', to: '°c' })).toEqual(ok('-18'));
});

test('a picked line keeps the ingredient, and stays by ingredient when that is where the cook is', () => {
  const [milk] = converterLines([{ items: [{ id: 'm', name: 'milk', quantity: { value: 2 }, unitText: 'pints' }] }]);
  if (!milk) throw new Error('no line');
  const byIngredient = { ...converterStart('ingredient'), ingredient: 'milk' } as const;
  expect(withLine(byIngredient, milk)).toMatchObject({
    category: 'ingredient',
    ingredient: 'milk',
    amount: '2',
    from: 'pt',
    to: 'g',
  });
  expect(withLine({ ...converterStart('weight'), ingredient: 'milk' }, milk)).toMatchObject({
    category: 'liquid',
    ingredient: 'milk',
  });
});

test('empty and unreadable amounts give no number', () => {
  expect(converterResult({ ...converterStart('weight'), amount: ' ' })).toEqual({ status: 'empty' });
  for (const amount of ['abc', '-2', '0']) {
    expect(converterResult({ ...converterStart('weight'), amount })).toEqual({ status: 'invalid' });
  }
});

test('changing the source of an ingredient conversion keeps the target on the other side', () => {
  const flour = converterStart('ingredient');
  expect(withFrom(flour, 'g').to).toBe('cup');
  expect(withFrom(withFrom(flour, 'g'), 'tbsp').to).toBe('g');
  expect(withFrom({ ...flour, to: 'kg' }, 'ml').to).toBe('kg');
});

test('another kind keeps the amount when its unit is offered there, else starts afresh', () => {
  const cups = { ...converterStart('volume'), amount: '1 1/2' };
  expect(withCategory(cups, 'ingredient')).toMatchObject({ amount: '1 1/2', from: 'cup', to: 'g' });
  expect(withCategory({ ...cups, from: 'ml' }, 'liquid')).toMatchObject({ from: 'ml', to: 'pt' });
  expect(withCategory(cups, 'temperature')).toEqual(converterStart('temperature'));
});

test('recipe lines with a known unit prefill the form, scaled', () => {
  const lines = converterLines(
    [
      {
        items: [
          { id: 'a', name: 'flour', quantity: { value: 1.5 }, unitText: 'Cups' },
          { id: 'b', name: 'butter', quantity: { value: 100 }, unitText: 'g' },
          { id: 'c', name: 'stock', quantity: { value: 500 }, unitText: 'ml' },
          { id: 'd', name: 'garlic', quantity: { value: 2 }, unitText: 'cloves' },
          { id: 'e', name: 'salt', quantity: null, unitText: 'g' },
        ],
      },
    ],
    2,
  );
  expect(lines.map((l) => [l.label, l.form.category, l.form.amount, l.form.from, l.form.to])).toEqual([
    ['3 Cups flour', 'volume', '3', 'cup', 'ml'],
    ['200 g butter', 'weight', '200', 'g', 'oz'],
    ['1000 ml stock', 'volume', '1000', 'ml', 'cup'],
  ]);
});
