'use strict';

const MAX_BYTES = 128 * 1024;
const DIALECT = 'https://json-schema.org/draft/2020-12/schema';
const SCALARS = new Set(['string', 'number', 'boolean', 'null']);
const ANNOTATIONS = ['title', 'description', 'default'];
const TYPE_KEYS = new Map([
  ['object', ['properties', 'required', 'additionalProperties']],
  ['array', ['items']],
]);

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function pointer(path, key) {
  return path + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1');
}

function reject(path, message) {
  throw new Error(JSON.stringify(path || '#') + ': ' + message);
}

function render(schema, path, depth) {
  if (depth > 32) reject(path, 'schema nesting exceeds 32 levels');
  if (!record(schema)) reject(path, 'expected a schema object');

  const { type } = schema;
  const scalarUnion = Array.isArray(type) && type.length === 2 &&
    type.includes('null') && type.some(value => value !== 'null' && SCALARS.has(value));
  if (!TYPE_KEYS.has(type) && !SCALARS.has(type) && !scalarUnion) {
    reject(pointer(path, 'type'), 'expected object, array, scalar or nullable scalar');
  }

  const allowed = new Set(['type', ...ANNOTATIONS, ...(TYPE_KEYS.get(type) ?? [])]);
  if (depth === 0) allowed.add('$schema');
  for (const key of Object.keys(schema)) {
    if (!allowed.has(key)) reject(pointer(path, key), 'unsupported keyword for this type');
  }
  for (const key of ['title', 'description']) {
    if (Object.hasOwn(schema, key) && typeof schema[key] !== 'string') {
      reject(pointer(path, key), 'expected a string');
    }
  }
  if (scalarUnion) return type.find(value => value !== 'null') + ' | null';
  if (SCALARS.has(type)) return type;
  if (type === 'array') return 'Array<' + render(schema.items, pointer(path, 'items'), depth + 1) + '>';

  if (schema.additionalProperties !== false) {
    reject(pointer(path, 'additionalProperties'), 'expected false for a closed record');
  }
  const properties = schema.properties;
  if (!record(properties) || Object.keys(properties).length === 0) {
    reject(pointer(path, 'properties'), 'expected at least one named property');
  }
  const required = Object.hasOwn(schema, 'required') ? schema.required : [];
  const requiredPath = pointer(path, 'required');
  if (!Array.isArray(required)) reject(requiredPath, 'expected an array of property names');
  const mandatory = new Set();
  for (const [index, name] of required.entries()) {
    if (typeof name !== 'string' || !Object.hasOwn(properties, name) || mandatory.has(name)) {
      reject(pointer(requiredPath, String(index)), 'expected a unique name declared in properties');
    }
    mandatory.add(name);
  }

  const indent = '  '.repeat(depth);
  const fields = Object.keys(properties).sort().map(name => {
    // Escape line separators even on runtimes where JSON.stringify leaves them literal.
    const key = JSON.stringify(name).replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
    const value = render(properties[name], pointer(pointer(path, 'properties'), name), depth + 1);
    return indent + '  ' + key + (mandatory.has(name) ? '' : '?') + ': ' + value + ';';
  });
  return '{\n' + fields.join('\n') + '\n' + indent + '}';
}

// Native parsing validates the grammar. This bounded second pass rejects
// duplicate object members (including equivalent escaped spellings) instead
// of silently treating the last schema constraint as authoritative.
function assertUniqueObjectKeys(text) {
  let index = 0;
  const whitespace = () => { while (/[ \t\r\n]/.test(text[index] || 'x')) index++; };
  function string() {
    const start = index++;
    while (index < text.length) {
      const c = text[index++];
      if (c === '\\') index++;
      else if (c === '"') return JSON.parse(text.slice(start, index));
    }
    throw new Error('invalid JSON string');
  }
  function value(depth) {
    if (depth > 64) throw new Error('JSON structure nesting exceeds 64 levels');
    whitespace();
    const ch = text[index];
    if (ch === '{') {
      index++; whitespace();
      const keys = new Set();
      if (text[index] === '}') { index++; return; }
      while (true) {
        whitespace();
        const key = string();
        if (keys.has(key)) throw new Error('duplicate JSON object member');
        keys.add(key);
        whitespace(); index++; // colon; syntax already verified by JSON.parse
        value(depth + 1); whitespace();
        if (text[index++] === '}') return;
      }
    }
    if (ch === '[') {
      index++; whitespace();
      if (text[index] === ']') { index++; return; }
      while (true) {
        value(depth + 1); whitespace();
        if (text[index++] === ']') return;
      }
    }
    if (ch === '"') { string(); return; }
    while (index < text.length && !/[\s,}\]]/.test(text[index])) index++;
  }
  value(0);
  whitespace();
  if (index !== text.length) throw new Error('invalid JSON');
}

function generate(text) {
  if (typeof text !== 'string') throw new TypeError('expected JSON text');
  if (Buffer.byteLength(text, 'utf8') > MAX_BYTES) throw new Error('schema exceeds 128 KiB');
  let schema;
  try {
    schema = JSON.parse(text);
  } catch {
    throw new Error('invalid JSON');
  }
  assertUniqueObjectKeys(text);
  if (schema?.type !== 'object') reject('/type', 'root type must be object');
  if (Object.hasOwn(schema, '$schema') && schema.$schema !== DIALECT) {
    reject('/$schema', 'only draft 2020-12 is supported');
  }
  return 'export type SchemaRecord = ' + render(schema, '', 0) + ';\n';
}

module.exports = { generate, MAX_BYTES };
