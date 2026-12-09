import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import pool from '../src/config/db.js';
import { provisionAdmin } from '../src/modules/ym02/provisionAdmin.js';

let input;
let muted = false;
try {
  if (!stdin.isTTY || !stdout.isTTY) throw new Error('Run this command in an interactive terminal.');
  if (!process.env.DATABASE_URL?.trim()) throw new Error('Set DATABASE_URL in backend/.env to the database for this deployment.');
  const output = new Writable({
    write(chunk, encoding, done) {
      if (muted) done();
      else stdout.write(chunk, encoding, done);
    },
  });
  input = createInterface({ input: stdin, output, terminal: true, historySize: 0 });
  async function secret(prompt) {
    stdout.write(prompt);
    muted = true;
    try { return await input.question(''); }
    finally { muted = false; stdout.write('\n'); }
  }
  const database = new URL(process.env.DATABASE_URL);
  console.log(`Target database: ${database.hostname}${database.pathname}`);
  const name = await input.question('Admin name: ');
  const email = (await input.question('Admin email: ')).trim();
  const password = await secret('Admin password (hidden): ');
  if (password !== await secret('Repeat password (hidden): ')) throw new Error('Passwords did not match.');
  if ((await input.question('Create this admin in the database shown above? Type yes: ')).trim() !== 'yes') {
    throw new Error('Admin creation cancelled.');
  }
  await provisionAdmin(pool, { name, email, password });
  console.log('Admin created. Open /account/login and sign in with your email and password.');
} catch (error) {
  console.error(error.code ? `Admin setup failed (${error.code}). Check the database connection and schema.` : error.message);
  process.exitCode = 1;
} finally {
  input?.close();
  await pool.end();
}
