import type { FastifyInstance } from 'fastify';
import type { Clock, Logger } from '../src/ports.js';
import type { Config } from '../src/config.js';
import { loadConfig } from '../src/config.js';
import { wire, type WireOverrides, type Wiring } from '../src/container.js';
import { buildApp } from '../src/http/server.js';
import { demoCatalog, type StaticCatalog } from '../src/adapters/catalog.js';

export class FakeClock implements Clock {
  constructor(public current = 1_700_000_000_000) {}
  now(): number {
    return this.current;
  }
  advance(ms: number): void {
    this.current += ms;
  }
}

export class SilentLogger implements Logger {
  info(): void {}
  warn(): void {}
  error(): void {}
}

export interface Harness {
  readonly config: Config;
  readonly wiring: Wiring;
  readonly app: FastifyInstance;
  readonly catalog: StaticCatalog;
  readonly clock: FakeClock;
  close(): Promise<void>;
}

export async function makeHarness(
  overrides: WireOverrides = {},
  configOverrides: Partial<Config> = {},
): Promise<Harness> {
  const base = loadConfig({ NODE_ENV: 'test' });
  const config: Config = {
    ...base,
    rateLimit: { capacity: 100_000, refillPerSecond: 10_000 },
    ...configOverrides,
  };
  const clock = (overrides.clock as FakeClock | undefined) ?? new FakeClock();
  const catalog = (overrides.catalog as StaticCatalog | undefined) ?? demoCatalog();
  const wiring = await wire(config, {
    clock,
    catalog,
    logger: new SilentLogger(),
    ...overrides,
  });
  const app = await buildApp({
    config,
    service: wiring.service,
    catalog: wiring.catalog,
    tokens: wiring.tokens,
    rateLimiter: wiring.rateLimiter,
    store: wiring.store,
    logger: wiring.logger,
  });
  await app.ready();
  return {
    config,
    wiring,
    app,
    catalog,
    clock,
    async close(): Promise<void> {
      await app.close();
      await wiring.close();
    },
  };
}
