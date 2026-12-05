#!/usr/bin/env node
// A complete commitizen adapter using the adapter protocol, with no
// dependencies. commitizen runs this file and commits whatever it writes to
// CZ_MESSAGE_FILE. Run on its own, it prints the message instead.
import fs from 'node:fs';
import { createInterface } from 'node:readline/promises';

const config = process.env.CZ_CONFIG_FILE
  ? JSON.parse(fs.readFileSync(process.env.CZ_CONFIG_FILE, 'utf8'))
  : {};
const types = config.types || ['feat', 'fix', 'docs', 'chore'];

const rl = createInterface({ input: process.stdin, output: process.stdout });
const lines = rl[Symbol.asyncIterator]();

async function ask(question) {
  process.stdout.write(question);
  const { value, done } = await lines.next();
  // Ctrl-C or end of input: exit non-zero, so commitizen commits nothing.
  if (done) process.exit(130);
  return value.trim();
}

const type = await ask(`Type (${types.join(', ')}): `);
const subject = await ask('Subject: ');
rl.close();

if (!types.includes(type) || subject === '') {
  console.error(`A type from ${types.join(', ')} and a subject are required.`);
  process.exit(1);
}

const message = `${type}: ${subject}\n`;
if (process.env.CZ_MESSAGE_FILE) {
  fs.writeFileSync(process.env.CZ_MESSAGE_FILE, message);
} else {
  process.stdout.write(message);
}
