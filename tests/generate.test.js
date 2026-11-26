'use strict';

import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { generate, MAX_BYTES } = require('../src/index.cjs');

function closed(properties, required = []) {
  return { type: 'object', properties, required, additionalProperties: false };
}

function declaration(schema) {
  return generate(JSON.stringify(schema));
}

test('missing, nullable and defaulted fields remain independent', () => {
  const schema = closed({
    region: { type: 'string' },
    display: { type: ['null', 'string'] },
    label: { type: 'string', default: 'main' },
  }, ['region', 'display']);
  assert.equal(declaration(schema), [
    'export type SchemaRecord = {',
    '  "display": string | null;',
    '  "label"?: string;',
    '  "region": string;',
    '};',
    '',
  ].join('\n'));
});

test('renders nested arrays of closed records with quoted keys', () => {
  const schema = closed({ rows: { type: 'array', items: closed({
    ['__proto__']: { type: 'null' },
    'x"\u2028': { type: 'boolean' },
  }) } }, ['rows']);
  assert.equal(declaration(schema),
    'export type SchemaRecord = {\n  "rows": Array<{\n      "__proto__"?: null;\n' +
    '      "x\\"\\u2028"?: boolean;\n    }>;\n};\n');
});

test('fails on constraints the declaration cannot convey', () => {
  assert.throws(() => declaration(closed({ 'a/b~c': { type: 'string', pattern: '^west$' } })),
    /\/properties\/a~1b~0c\/pattern.*unsupported/);
  assert.throws(() => declaration(closed({ value: { type: 'string', $ref: 'another.json' } })),
    /\/properties\/value\/\$ref.*unsupported/);
});

test('fails on malformed required lists and open objects', () => {
  assert.throws(() => declaration(closed({ id: { type: 'number' } }, ['typo'])), /\/required\/0/);
  assert.throws(() => declaration(closed({ id: { type: 'number' } }, ['id', 'id'])), /\/required\/1/);
  assert.throws(() => declaration({ type: 'object' }), /\/additionalProperties/);
});

test('checks input, depth, and dialect', () => {
  assert.throws(() => generate('{'), /invalid JSON/);
  assert.throws(() => generate('수'.repeat(Math.ceil(MAX_BYTES / 3) + 1)), /128 KiB/);
  let item = { type: 'number' };
  for (let i = 0; i < 32; i += 1) item = { type: 'array', items: item };
  assert.throws(() => declaration(closed({ item })), /nesting/);
  assert.throws(() => declaration({ ...closed({ item }), $schema: 'another' }), /only draft/);
  assert.match(declaration({ ...closed({ id: { type: 'number' } }),
    $schema: 'https://json-schema.org/draft/2020-12/schema' }), /"id"\?: number/);
});

test('rejects duplicate JSON keys before schema interpretation', () => {
  assert.throws(() => generate('{"type":"string","type":"object","properties":{"id":{"type":"string"}},"additionalProperties":false}'), /duplicate JSON object member/);
  assert.throws(() => generate('{"type":"object","properties":{"id":{"type":"number"},"\\u0069d":{"type":"string"}},"additionalProperties":false}'), /duplicate JSON object member/);
  assert.throws(() => generate('{"type":"object","properties":{"id":{"type":"string","default":{"x":1,"x":2}}},"additionalProperties":false}'), /duplicate JSON object member/);
  assert.match(generate('{"type":"object","properties":{"a":{"type":"string"},"b":{"type":"string"}},"additionalProperties":false}'), /"a"\?: string/);
});
test('bounds deeply nested ignored annotations too', () => {
  const nested = '['.repeat(66) + '0' + ']'.repeat(66);
  const text = '{"type":"object","properties":{"id":{"type":"number","default":' + nested + '}},"additionalProperties":false}';
  assert.throws(() => generate(text), /structure nesting/);
});
test('accepts escaped punctuation in string values and property names', () => {
  assert.match(declaration(closed({'a"\\b': {type:'string',description:'{,:} [x] "quoted"'}})), /"a\\"\\\\b"\?: string/);
});
test('ESM and CommonJS export the same implementation', async () => {
  const esm=await import('record-schema-dts');
  assert.equal(esm.generate,generate);
});
