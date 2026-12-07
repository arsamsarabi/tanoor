// bun test preload for the web app: a DOM (happy-dom) and Testing Library cleanup between tests.
import { afterEach } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

GlobalRegistrator.register({ url: 'http://localhost:3000/' });

const { cleanup } = await import('@testing-library/react');
// Animations finish at once: tests check state, and happy-dom rejects a cancelled animation's promise unhandled.
const { MotionGlobalConfig } = await import('motion/react');
MotionGlobalConfig.skipAnimations = true;
afterEach(() => cleanup());
