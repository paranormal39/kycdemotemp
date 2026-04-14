// Private Commerce Demo - Real ZK Preprod Entry Point

import pino from 'pino';
import { PreprodConfig } from './config.js';
import { run } from './commerce-real-cli.js';
import { mkdirSync } from 'fs';
import { dirname } from 'path';

const config = new PreprodConfig();

mkdirSync(dirname(config.logDir), { recursive: true });

const logger = pino(
  {
    level: process.env.DEBUG_LEVEL ?? 'info',
  },
  pino.destination(config.logDir),
);

run(config, logger).catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
