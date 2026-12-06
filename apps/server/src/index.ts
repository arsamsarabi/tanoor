// Entry point: validates config, connects to Postgres, serves the API (and the built web app in production).
import { log } from '@tanoor/core/log';
import { createDb, ping } from '@tanoor/db';
import { loadConfig } from './config';
import { createApp } from './http';

const config = loadConfig();
const { db } = createDb(config.DATABASE_URL);
const app = createApp({ ping: () => ping(db), webDir: config.TANOOR_WEB_DIR });
const server = Bun.serve({ port: config.PORT, fetch: app.fetch });
log.info('api listening', { port: server.port });
