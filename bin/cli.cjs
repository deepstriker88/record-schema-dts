#!/usr/bin/env node
'use strict';

const { openSync, closeSync, readSync, fstatSync } = require('node:fs');
const { generate, MAX_BYTES } = require('../src/index.cjs');

function readSchema(path) {
  // Nonblocking open keeps FIFOs from waiting for a writer on POSIX.
  const { O_RDONLY, O_NONBLOCK } = require('node:fs').constants;
  const fd = openSync(path, O_RDONLY | O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile()) throw new Error('expected a regular schema file');
    if (stat.size > MAX_BYTES) throw new Error('schema exceeds 128 KiB');
    const bytes = Buffer.alloc(MAX_BYTES + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = readSync(fd, bytes, length, bytes.length - length, null);
      if (!count) break;
      length += count;
    }
    if (length > MAX_BYTES) throw new Error('schema exceeds 128 KiB');
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes.subarray(0, length));
  } finally {
    closeSync(fd);
  }
}

try {
  const [path, ...extra] = process.argv.slice(2);
  if (path === '--help' && !extra.length) {
    process.stdout.write('Usage: record-schema-dts <schema.json>\nSupports a checked subset of closed draft 2020-12 records.\n');
    process.exit(0);
  }
  if (!path || extra.length) throw new Error('usage: record-schema-dts <schema.json>');
  process.stdout.write(generate(readSchema(path)));
} catch (error) {
  const message = error.code ? 'could not read schema file' : error.message;
  process.stderr.write('record-schema-dts: ' + message.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ') + '\n');
  process.exitCode = 1;
}
