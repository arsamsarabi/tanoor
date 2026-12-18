import { expect, test } from 'bun:test';
import { shareTags } from './share-tags';

const base = {
  title: 'Pilau',
  description: null,
  image: null,
  url: 'https://t.example/recipes/1',
  type: 'article',
} as const;

test('a cook cannot break out of an attribute or add a tag', () => {
  const html = shareTags({ ...base, title: 'A "quoted" <b>name</b> & more' });
  expect(html).toContain('content="A &quot;quoted&quot; &lt;b&gt;name&lt;/b&gt; &amp; more"');
  expect(html).not.toContain('<b>');
});

test('a long description is cut at a word with an ellipsis', () => {
  const html = shareTags({ ...base, description: `${'word '.repeat(80)}` });
  const content = /og:description" content="([^"]*)"/.exec(html)?.[1] ?? '';
  expect(content.length).toBeLessThanOrEqual(200);
  expect(content.endsWith('…')).toBe(true);
});

test('the card is large only when there is a picture; no description means no description tag', () => {
  expect(shareTags(base)).toContain('content="summary"');
  expect(shareTags(base)).not.toContain('og:description');
  expect(shareTags({ ...base, image: 'https://t.example/a.webp' })).toContain('summary_large_image');
});
