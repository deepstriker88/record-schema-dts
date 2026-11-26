# Record Schema DTS

Generate a TypeScript type from a JSON Schema file for a closed record, such as a settings object. Keep the list of fields in one place and get an error when the file uses a constraint the tool cannot translate.

## What it does

The command reads one local schema and prints a declaration exporting `SchemaRecord`. Required fields stay required. Optional fields allow omission, and nullable fields explicitly include `null`.

## Quick start

From the package source directory, pack and install it in a separate project. The commands below use a POSIX shell.

```sh
npm pack
package="$PWD/record-schema-dts-0.1.0.tgz"
work="$(mktemp -d)"
cd "$work"
npm install --offline --no-audit "$package"

cat > settings.json <<'JSON'
{"type":"object","additionalProperties":false,"properties":{"region":{"type":"string"},"label":{"type":"string"}},"required":["region"]}
JSON
./node_modules/.bin/record-schema-dts settings.json > settings.d.ts
cat settings.d.ts
```

Expected output:

```typescript
export type SchemaRecord = {
  "label"?: string;
  "region": string;
};
```

## Common examples

Use `"type":["string","null"]` for a nullable string. Include its name in `required` if the field must be present even when its value is null. A `default` annotation leaves the field's presence rules unchanged.

Import the generated declaration from a TypeScript file beside it:

```typescript
import type { SchemaRecord } from './settings';
const settings: SchemaRecord = { region: 'west' };
```

## API

Run `record-schema-dts <schema.json>`. On success it prints a declaration to stdout and exits 0. On failure it prints an error to stderr and exits 1. Paths in schema errors are JSON Pointers.

The supported subset requires a nonempty root object with `properties` and `additionalProperties: false`. Nested objects follow the same rule. Use `required` to list declared mandatory fields and `items` for arrays with a single element schema. Scalar types are `string`, `number`, `boolean`, and `null`. A two-element `type` array may combine a scalar with null. The tool checks `title` and `description` as string annotations and ignores `default` during generation. If supplied, the root `$schema` must identify draft 2020-12.

## Requirements

Node.js 22 or later, npm for installation, and UTF-8 JSON input. Enable TypeScript's `strict` and `exactOptionalPropertyTypes` options when consuming the output.

## Security and limitations

The CLI reads at most 128 KiB plus one byte from a regular file, limits schema nesting to 32 levels below the root, and performs no reference resolution or network requests. Duplicate JSON member names (including equivalent escaped names) are rejected before schema interpretation. Nested JSON annotations are limited to 64 structural levels.

The declaration supports static structural typing. Keep a runtime validator for external data and closed-object enforcement. The generator rejects references, patterns, integers, tuples, composition, and other keywords outside the supported subset. JSON Schema numbers also have a narrower value domain than TypeScript numbers.

## Troubleshooting

For an unsupported keyword, check the reported JSON Pointer. Keep the original schema and use a generator that supports the constraint when it is required. If generation fails while using shell redirection, the shell may have truncated the target file. Write to a temporary file and replace the old declaration only after the command succeeds.

JSON object members must be unique, including equivalent escaped names. Deep JSON structure is also bounded, including ignored annotations. TypeScript object types are structural and are not runtime validation or a proof of closed-record enforcement.


## Installation and support

Install the included .tgz archive using `npm install --offline --ignore-scripts ./record-schema-dts-0.1.0.tgz` from a fresh local project (Node.js 22+). Use the included archive and `npx --no-install` to avoid downloading a different version.

```sh
npx --no-install record-schema-dts settings.json
```

Use synthetic or redacted inputs in bug reports. Optional support: https://buymeacoffee.com/eztoolgo (no entitlement or subscription).

## Download and run

Use the versioned download ZIP attached to the corresponding release. Extract the complete archive and open index.html for the local interface and setup steps. No account or subscription is required.
