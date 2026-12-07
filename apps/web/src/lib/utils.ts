import { createCn } from 'cn/engine';
import tables from './cn-tables.gen';

/**
 * `cn` that knows our theme tokens: the tables are compiled from styles/globals.css (see vite.config.ts),
 * so `cn('text-small', 'text-muted-foreground')` keeps the size. Import it from here, never from 'cn'.
 */
export const cn: ReturnType<typeof createCn> = createCn(tables);
