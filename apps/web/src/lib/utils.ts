import { createCn } from 'cn/config';

/**
 * `cn` that knows our theme tokens (styles/globals.css): without this it can't tell `text-small` is a
 * size, and `cn('text-small', 'text-muted-foreground')` drops the size.
 */
export const cn: ReturnType<typeof createCn> = createCn({
  extend: {
    classGroups: {
      'font-size': [{ text: ['display', 'display-md', 'title', 'section', 'group', 'body', 'step', 'small', 'label'] }],
      shadow: [{ shadow: ['float'] }],
    },
  },
});
