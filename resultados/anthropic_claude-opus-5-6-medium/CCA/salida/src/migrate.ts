import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { databaseUrl } from './config.ts';

const files = ['schema.sql', ...(process.argv.includes('--seed') ? ['seed.sql'] : [])];
const client = new pg.Client(databaseUrl());
await client.connect();
try {
  for (const file of files) {
    await client.query(await readFile(new URL(`../db/${file}`, import.meta.url), 'utf8'));
    console.log(`Aplicado ${file}`);
  }
} finally {
  await client.end();
}
