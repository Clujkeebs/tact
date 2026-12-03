#!/usr/bin/env node
/**
 * Print every migration in order, for pasting into the Supabase SQL editor.
 *
 * Uses the same discovery rule as `db:verify`, so a non-numbered `.sql` file is
 * never printed for Supabase while being skipped by the checker.
 */

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { listMigrations } from "./migrations.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const directory = join(root, "supabase/migrations");

for (const file of listMigrations(directory)) {
  const sql = readFileSync(join(directory, file), "utf8");
  process.stdout.write(sql);
  // Never let a file without a trailing newline swallow the next file's header.
  if (!sql.endsWith("\n")) process.stdout.write("\n");
}
