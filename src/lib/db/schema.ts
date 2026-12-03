import raw from "./schema-contract.json";
import { inspectContract } from "./contract.mjs";
import type { SchemaContract } from "./contract.mjs";

/**
 * Typed access to the single schema contract in `schema-contract.json`.
 *
 * The JSON file is the only definition of the expected tables, columns and
 * functions. `/api/health` probes it, and `scripts/verify-migrations.mjs`
 * executes the migrations and checks both directions: everything declared must
 * exist, and nothing else may exist in `public`.
 *
 * Shape validation lives in `contract.mjs`, the one implementation both this
 * module and the verifier execute. A malformed manifest produces named
 * `contractIssues`; health reports them and fails closed, and the verifier exits
 * non-zero with the same issues. The normalizer only drops entries that the
 * validator already named, so nothing disappears silently.
 */

export type {
  SchemaContract,
  SchemaContractColumn,
  SchemaContractFunction,
  SchemaContractTable,
} from "./contract.mjs";

const inspection = inspectContract(raw);

export const contractIssues = inspection.issues;
export const schemaContract: SchemaContract = inspection.contract;

/** Tables to probe through PostgREST, using the declared probe column. */
export const tableChecks = schemaContract.tables.map((table) => ({
  table: table.name,
  path: `/rest/v1/${table.name}?select=${table.probe}&limit=0`,
  migration: table.migration,
}));

/** Columns added after a table's creation, which catch a partially applied migration. */
export const columnChecks = schemaContract.tables.flatMap((table) =>
  table.addedColumns.map((column) => ({
    column: `${table.name}.${column.name}`,
    path: `/rest/v1/${table.name}?select=${column.name}&limit=0`,
    migration: column.migration,
  })),
);

/** Callable RPCs only; trigger helper functions are verified but not probed. */
export const functionChecks = schemaContract.functions
  .filter((fn) => fn.kind === "rpc")
  .map((fn) => ({
    name: fn.name,
    path: `/rest/v1/rpc/${fn.name}`,
    migration: fn.migration,
  }));
