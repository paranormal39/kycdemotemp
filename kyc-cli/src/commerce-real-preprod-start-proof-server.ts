// Private Commerce Demo - Real ZK Preprod with Auto Proof Server

import pino from 'pino';
import { PreprodConfig } from './config.js';
import { run } from './commerce-real-cli.js';
import { mkdirSync } from 'fs';
import { dirname } from 'path';
import { DockerComposeEnvironment } from 'testcontainers';
import path from 'path';

const config = new PreprodConfig();

mkdirSync(dirname(config.logDir), { recursive: true });

const logger = pino(
  {
    level: process.env.DEBUG_LEVEL ?? 'info',
  },
  pino.destination(config.logDir),
);

const currentDir = path.resolve(new URL(import.meta.url).pathname, '..');

const dockerEnv = new DockerComposeEnvironment(currentDir, 'proof-server.yml');

run(config, logger, dockerEnv).catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
