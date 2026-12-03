/**
 * Types for the shared `contract.mjs` validator. The implementation stays plain
 * ESM so `node scripts/verify-migrations.mjs` can load it without a build step;
 * this declaration is what `tsc --noEmit` and Next.js see.
 */

export interface SchemaContractColumn {
  name: string;
  migration: string;
}

export interface SchemaContractTable {
  name: string;
  migration: string;
  probe: string;
  columns: string[];
  addedColumns: SchemaContractColumn[];
}

export interface SchemaContractFunction {
  name: string;
  args: string[];
  kind: "rpc" | "trigger";
  migration: string;
}

export interface SchemaContract {
  tables: SchemaContractTable[];
  functions: SchemaContractFunction[];
}

export interface ContractInspection {
  valid: boolean;
  issues: string[];
  contract: SchemaContract;
}

export function normalizeArgs(value: unknown): string;
export function functionKey(fn: { name?: unknown; args?: unknown }): string;
export function inspectContract(input: unknown): ContractInspection;
