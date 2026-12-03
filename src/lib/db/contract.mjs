/**
 * The single validator and normalizer for `schema-contract.json`.
 *
 * Both consumers execute this file: `src/lib/db/schema.ts` (used by
 * `/api/health`) and `scripts/verify-migrations.mjs` (used by `db:verify`).
 * Keeping it plain ESM lets the TypeScript route import it through
 * `contract.d.mts` and lets the `.mjs` verifier import it directly, with no
 * build step and no second copy of the rules.
 *
 * A malformed manifest yields a named issue for every problem and a contract
 * containing only entries that passed validation. Consumers must treat a
 * non-empty issue list as a hard failure; health does, and so does the
 * verifier. Nothing is dropped silently.
 */

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function requiredString(value) {
  return typeof value === "string" && value.length > 0;
}

// PostgreSQL reports canonical type names; the contract may use short aliases.
// Both consumers use this key, so even alias-equivalent overloads collide in
// the validator instead of overwriting each other downstream.
const TYPE_ALIASES = {
  int: "integer",
  int2: "smallint",
  int4: "integer",
  int8: "bigint",
  bool: "boolean",
  float4: "real",
  float8: "double precision",
  varchar: "character varying",
};

/** @param {unknown} value */
export function normalizeArgs(value) {
  return String(value ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => TYPE_ALIASES[part] ?? part)
    .join(", ");
}

/** @param {{ name?: unknown, args?: unknown }} fn */
export function functionKey(fn) {
  return `${fn.name}(${normalizeArgs((fn.args ?? []).join(", "))})`;
}

/**
 * Validate and normalize a parsed contract document.
 *
 * @param {unknown} input
 * @returns {{
 *   valid: boolean,
 *   issues: string[],
 *   contract: {
 *     tables: Array<{
 *       name: string,
 *       migration: string,
 *       probe: string,
 *       columns: string[],
 *       addedColumns: Array<{ name: string, migration: string }>
 *     }>,
 *     functions: Array<{
 *       name: string,
 *       args: string[],
 *       kind: "rpc" | "trigger",
 *       migration: string
 *     }>
 *   }
 * }}
 */
export function inspectContract(input) {
  const issues = [];
  const source = isObject(input) ? input : {};
  const rawTables = Array.isArray(source.tables) ? source.tables : null;
  const rawFunctions = Array.isArray(source.functions) ? source.functions : null;

  if (!rawTables) issues.push("`tables` must be an array");
  else if (rawTables.length === 0) issues.push("`tables` must not be empty");
  if (!rawFunctions) issues.push("`functions` must be an array");
  else if (rawFunctions.length === 0) issues.push("`functions` must not be empty");

  const tables = [];
  const tableNames = new Set();

  for (const [index, entry] of (rawTables ?? []).entries()) {
    const label = `tables[${index}]`;
    if (!isObject(entry)) {
      issues.push(`${label} must be an object`);
      continue;
    }

    let valid = true;
    const name = typeof entry.name === "string" ? entry.name : "";
    if (!name) {
      issues.push(`${label}.name is missing`);
      valid = false;
    } else if (tableNames.has(name)) {
      issues.push(`${label}.name duplicates "${name}"`);
      valid = false;
    } else {
      tableNames.add(name);
    }

    const migration = typeof entry.migration === "string" ? entry.migration : "";
    if (!requiredString(migration)) {
      issues.push(`${label}.migration is missing`);
      valid = false;
    }

    let columns = [];
    if (!Array.isArray(entry.columns) || entry.columns.length === 0) {
      issues.push(`${label}.columns must be a non-empty array of column names`);
      valid = false;
    } else if (entry.columns.some((column) => !requiredString(column))) {
      issues.push(`${label}.columns entries must be non-empty strings`);
      valid = false;
    } else {
      columns = [...entry.columns];
      const seen = new Set();
      for (const column of columns) {
        if (seen.has(column)) {
          issues.push(`${label}.columns has duplicate "${column}"`);
          valid = false;
        }
        seen.add(column);
      }
    }

    const addedColumns = [];
    if (entry.addedColumns !== undefined) {
      if (!Array.isArray(entry.addedColumns)) {
        issues.push(`${label}.addedColumns must be an array when present`);
        valid = false;
      } else {
        const seen = new Set(columns);
        for (const [position, column] of entry.addedColumns.entries()) {
          const columnLabel = `${label}.addedColumns[${position}]`;
          if (!isObject(column)) {
            issues.push(`${columnLabel} must be an object`);
            valid = false;
            continue;
          }
          if (!requiredString(column.name)) {
            issues.push(`${columnLabel}.name is missing`);
            valid = false;
          } else if (seen.has(column.name)) {
            issues.push(`${columnLabel} duplicates column "${column.name}"`);
            valid = false;
          }
          if (!requiredString(column.migration)) {
            issues.push(`${columnLabel}.migration is missing`);
            valid = false;
          }
          if (requiredString(column.name) && requiredString(column.migration) && !seen.has(column.name)) {
            seen.add(column.name);
            addedColumns.push({ name: column.name, migration: column.migration });
          }
        }
      }
    }

    let probe = columns[0] ?? "";
    if (entry.probe !== undefined) {
      if (!requiredString(entry.probe)) {
        issues.push(`${label}.probe must be a non-empty string when present`);
        valid = false;
      } else if (![...columns, ...addedColumns.map((column) => column.name)].includes(entry.probe)) {
        issues.push(`${label}.probe "${entry.probe}" is not a declared column`);
        valid = false;
      } else {
        probe = entry.probe;
      }
    }

    if (valid) tables.push({ name, migration, probe, columns, addedColumns });
  }

  const functions = [];
  const functionKeys = new Set();

  for (const [index, entry] of (rawFunctions ?? []).entries()) {
    const label = `functions[${index}]`;
    if (!isObject(entry)) {
      issues.push(`${label} must be an object`);
      continue;
    }

    let valid = true;
    const name = typeof entry.name === "string" ? entry.name : "";
    if (!requiredString(name)) {
      issues.push(`${label}.name is missing`);
      valid = false;
    }

    let args = [];
    if (!Array.isArray(entry.args)) {
      issues.push(`${label}.args must be an array`);
      valid = false;
    } else if (entry.args.some((arg) => !requiredString(arg))) {
      issues.push(`${label}.args entries must be non-empty strings`);
      valid = false;
    } else {
      args = [...entry.args];
    }

    if (entry.kind !== "rpc" && entry.kind !== "trigger") {
      issues.push(`${label}.kind must be rpc or trigger`);
      valid = false;
    }

    const migration = typeof entry.migration === "string" ? entry.migration : "";
    if (!requiredString(migration)) {
      issues.push(`${label}.migration is missing`);
      valid = false;
    }

    const key = functionKey({ name, args });
    if (functionKeys.has(key)) {
      issues.push(`${label} duplicates ${key}`);
      valid = false;
    } else {
      functionKeys.add(key);
    }

    if (valid) {
      functions.push({ name, args, kind: entry.kind, migration });
    }
  }

  return {
    valid: issues.length === 0,
    issues,
    contract: { tables, functions },
  };
}
