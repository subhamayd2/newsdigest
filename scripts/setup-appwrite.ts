import { loadEnvConfig } from "@next/env";
import { Client, OrderBy, Permission, Role, TablesDB, TablesDBIndexType } from "node-appwrite";
import { z } from "zod";

import { resolveAppwriteIds, type AppwriteIds } from "../src/lib/appwrite/ids";
import {
  TABLE_KEYS,
  TABLE_SPECS,
  validateTableSpecs,
  type AccessMode,
  type ColumnSpec,
  type IndexSpec,
  type TableKey,
  type TableSpec,
} from "./appwrite-schema";

const DATABASE_NAME = "News Digest";
const WAIT_TIMEOUT_MS = 120_000;
const POLL_INTERVAL_MS = 600;

type AppwriteTable = Awaited<ReturnType<TablesDB["getTable"]>>;
type AppwriteColumn = AppwriteTable["columns"][number];
type AppwriteIndex = AppwriteTable["indexes"][number];

const HELP = `Usage: npm run appwrite:setup -- [--dry-run] [--help]

Idempotently provisions the News Digest Appwrite schema (database, tables,
columns, indexes) described in scripts/appwrite-schema.ts.

  --dry-run   Validate and print the schema without calling Appwrite.
  --help      Show this help.

Environment (loaded from .env.local / .env by @next/env):
  NEXT_PUBLIC_APPWRITE_ENDPOINT    Appwrite API endpoint
  NEXT_PUBLIC_APPWRITE_PROJECT_ID  Project ID
  APPWRITE_SETUP_API_KEY           Local-only provisioning key with permission
                                   to manage databases, tables, columns, indexes

Targets Appwrite's TablesDB API (node-appwrite 33.x).`;

const setupEnvSchema = z.object({
  NEXT_PUBLIC_APPWRITE_ENDPOINT: z.url(),
  NEXT_PUBLIC_APPWRITE_PROJECT_ID: z.string().trim().min(1),
  APPWRITE_SETUP_API_KEY: z.string().trim().min(1),
});

type SetupEnv = z.infer<typeof setupEnvSchema>;

type CliOptions = {
  dryRun: boolean;
  help: boolean;
};

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { dryRun: false, help: false };

  for (const arg of argv) {
    if (arg === "--") {
      continue;
    }

    if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else {
      throw new Error(`Unknown argument "${arg}". Run with --help for usage.`);
    }
  }

  return options;
}

function parseSetupEnv(): SetupEnv {
  const parsed = setupEnvSchema.safeParse({
    NEXT_PUBLIC_APPWRITE_ENDPOINT: process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT,
    NEXT_PUBLIC_APPWRITE_PROJECT_ID: process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID,
    APPWRITE_SETUP_API_KEY: process.env.APPWRITE_SETUP_API_KEY,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");

    throw new Error(`Invalid setup environment. Check .env.local against .env.example. ${details}`);
  }

  return parsed.data;
}

function isNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 404
  );
}

function sameStringSet(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) {
    return false;
  }

  const set = new Set(left);
  return right.every((item) => set.has(item));
}

function permissionsFor(access: AccessMode): string[] {
  switch (access) {
    case "public-read":
      return [Permission.read(Role.any())];
    case "public-create":
      // Shared catalog rows: readable by anyone, created by signed-in users
      // through validated Server Actions; no client update/delete.
      return [Permission.read(Role.any()), Permission.create(Role.users())];
    case "user-create":
      // Create is table-level; rowSecurity keeps row contents owner-scoped.
      return [Permission.create(Role.users())];
    case "private":
      return [];
  }
}

function printDryRun(ids: AppwriteIds): void {
  const columns = TABLE_KEYS.reduce((total, key) => total + TABLE_SPECS[key].columns.length, 0);
  const indexes = TABLE_KEYS.reduce((total, key) => total + TABLE_SPECS[key].indexes.length, 0);

  console.log("Appwrite schema dry run (no API calls were made)");
  console.log(`Database: ${ids.databaseId}`);

  for (const key of TABLE_KEYS) {
    const spec = TABLE_SPECS[key];
    console.log(
      `  ${key} -> ${ids.collections[key]} | ${spec.columns.length} columns, ${spec.indexes.length} indexes, access=${spec.access}, rowSecurity=${spec.rowSecurity}`,
    );
  }

  console.log(
    `${TABLE_KEYS.length} tables, ${columns} columns, ${indexes} indexes. Schema validation passed.`,
  );
}

async function ensureDatabase(tables: TablesDB, databaseId: string): Promise<void> {
  try {
    await tables.get({ databaseId });
    console.log(`= database ${databaseId}`);
    return;
  } catch (error) {
    if (!isNotFound(error)) {
      throw error;
    }
  }

  await tables.create({ databaseId, name: DATABASE_NAME, enabled: true });
  console.log(`+ database ${databaseId}`);
}

function assertColumnMatches(tableKey: TableKey, spec: ColumnSpec, current: AppwriteColumn): void {
  const column = current as unknown as {
    type: string;
    required?: boolean;
    array?: boolean | null;
    size?: number;
    elements?: string[];
  };
  const location = `${tableKey}.${spec.key}`;

  // Appwrite reports enum columns with type "string" plus a format marker.
  const expectedType = spec.type === "enum" ? "string" : spec.type;

  if (column.type !== expectedType) {
    throw new Error(
      `Column ${location} is "${column.type}" in Appwrite but "${spec.type}" in the schema. Fix it manually before rerunning.`,
    );
  }

  if (Boolean(column.required) !== spec.required) {
    throw new Error(
      `Column ${location} has required=${Boolean(column.required)} in Appwrite but ${spec.required} in the schema. Fix it manually before rerunning.`,
    );
  }

  if (Boolean(column.array ?? false) !== Boolean(spec.array ?? false)) {
    throw new Error(
      `Column ${location} has a different array setting in Appwrite than in the schema. Fix it manually before rerunning.`,
    );
  }

  if (spec.type === "string" && typeof column.size === "number" && column.size < spec.size) {
    throw new Error(
      `Column ${location} is size ${column.size} in Appwrite but needs at least ${spec.size}. Fix it manually before rerunning.`,
    );
  }

  if (spec.type === "enum") {
    const currentElements = column.elements ?? [];
    if (!sameStringSet(currentElements, spec.elements)) {
      throw new Error(
        `Enum column ${location} has different elements in Appwrite than in the schema. Fix it manually before rerunning.`,
      );
    }
  }
}

function assertIndexMatches(tableKey: TableKey, spec: IndexSpec, current: AppwriteIndex): void {
  const index = current as unknown as { type: string; columns?: string[] };
  const location = `${tableKey}.${spec.key}`;

  if (index.type !== spec.type || (index.columns ?? []).join(",") !== spec.columns.join(",")) {
    throw new Error(
      `Index ${location} does not match the schema (type or columns differ). Fix it manually before rerunning.`,
    );
  }
}

async function createColumn(
  tables: TablesDB,
  databaseId: string,
  tableId: string,
  column: ColumnSpec,
): Promise<void> {
  const common = {
    databaseId,
    tableId,
    key: column.key,
    required: column.required,
    ...(column.description !== undefined ? { description: column.description } : {}),
  };

  switch (column.type) {
    case "string":
      await tables.createStringColumn({
        ...common,
        size: column.size,
        array: column.array ?? false,
      });
      break;
    case "integer":
      await tables.createIntegerColumn({
        ...common,
        min: column.min ?? null,
        max: column.max ?? null,
        array: column.array ?? false,
      });
      break;
    case "double":
      await tables.createFloatColumn({
        ...common,
        min: column.min ?? null,
        max: column.max ?? null,
        array: column.array ?? false,
      });
      break;
    case "boolean":
      await tables.createBooleanColumn({ ...common, array: column.array ?? false });
      break;
    case "datetime":
      await tables.createDatetimeColumn({ ...common, array: column.array ?? false });
      break;
    case "enum":
      await tables.createEnumColumn({
        ...common,
        elements: [...column.elements],
        array: column.array ?? false,
      });
      break;
  }
}

async function waitForColumns(
  tables: TablesDB,
  databaseId: string,
  tableId: string,
  tableKey: TableKey,
  spec: TableSpec,
): Promise<AppwriteTable> {
  const deadline = Date.now() + WAIT_TIMEOUT_MS;

  for (;;) {
    const table = await tables.getTable({ databaseId, tableId });
    let allAvailable = true;

    for (const columnSpec of spec.columns) {
      const current = table.columns.find((column) => column.key === columnSpec.key);

      if (!current) {
        allAvailable = false;
        continue;
      }

      const status = current as unknown as { status?: string; error?: string };

      if (status.status === "failed" || status.status === "stuck") {
        throw new Error(
          `Column ${tableKey}.${columnSpec.key} is ${status.status}: ${status.error || "unknown error"}`,
        );
      }

      if (status.status !== "available") {
        allAvailable = false;
      }
    }

    if (allAvailable) {
      return table;
    }

    if (Date.now() >= deadline) {
      throw new Error(`Timed out waiting for columns in table "${tableKey}".`);
    }

    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function ensureColumns(
  tables: TablesDB,
  databaseId: string,
  tableId: string,
  tableKey: TableKey,
  spec: TableSpec,
  table: AppwriteTable,
): Promise<void> {
  const existing = new Map(table.columns.map((column) => [column.key, column]));

  for (const column of spec.columns) {
    const current = existing.get(column.key);

    if (current) {
      assertColumnMatches(tableKey, column, current);
      continue;
    }

    await createColumn(tables, databaseId, tableId, column);
    console.log(`  + ${tableKey}.${column.key} (${column.type})`);
  }
}

async function waitForIndexes(
  tables: TablesDB,
  databaseId: string,
  tableId: string,
  tableKey: TableKey,
  spec: TableSpec,
): Promise<AppwriteTable> {
  if (spec.indexes.length === 0) {
    return tables.getTable({ databaseId, tableId });
  }

  const deadline = Date.now() + WAIT_TIMEOUT_MS;

  for (;;) {
    const table = await tables.getTable({ databaseId, tableId });
    let allAvailable = true;

    for (const indexSpec of spec.indexes) {
      const current = table.indexes.find((index) => index.key === indexSpec.key);

      if (!current) {
        allAvailable = false;
        continue;
      }

      const status = current as unknown as { status?: string; error?: string };

      if (status.status === "failed" || status.status === "stuck") {
        throw new Error(
          `Index ${tableKey}.${indexSpec.key} is ${status.status}: ${status.error || "unknown error"}`,
        );
      }

      if (status.status !== "available") {
        allAvailable = false;
      }
    }

    if (allAvailable) {
      return table;
    }

    if (Date.now() >= deadline) {
      throw new Error(`Timed out waiting for indexes in table "${tableKey}".`);
    }

    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function ensureIndexes(
  tables: TablesDB,
  databaseId: string,
  tableId: string,
  tableKey: TableKey,
  spec: TableSpec,
  table: AppwriteTable,
): Promise<void> {
  const existing = new Map(table.indexes.map((index) => [index.key, index]));

  for (const index of spec.indexes) {
    const current = existing.get(index.key);

    if (current) {
      assertIndexMatches(tableKey, index, current);
      continue;
    }

    await tables.createIndex({
      databaseId,
      tableId,
      key: index.key,
      type: index.type === "unique" ? TablesDBIndexType.Unique : TablesDBIndexType.Key,
      columns: [...index.columns],
      ...(index.orders
        ? {
            orders: index.orders.map((order) => (order === "asc" ? OrderBy.Asc : OrderBy.Desc)),
          }
        : {}),
      ...(index.lengths ? { lengths: [...index.lengths] } : {}),
      ...(index.description !== undefined ? { description: index.description } : {}),
    });
    console.log(`  + ${tableKey}.${index.key} (${index.type} index)`);
  }
}

async function ensureTable(
  tables: TablesDB,
  databaseId: string,
  tableId: string,
  tableKey: TableKey,
  spec: TableSpec,
): Promise<void> {
  const wantedPermissions = permissionsFor(spec.access);
  let table: AppwriteTable | undefined;

  try {
    table = await tables.getTable({ databaseId, tableId });
  } catch (error) {
    if (!isNotFound(error)) {
      throw error;
    }
  }

  if (!table) {
    table = await tables.createTable({
      databaseId,
      tableId,
      name: spec.name,
      permissions: wantedPermissions,
      rowSecurity: spec.rowSecurity,
      enabled: true,
      ...(spec.description !== undefined ? { description: spec.description } : {}),
    });
    console.log(`+ table ${tableKey} (${tableId})`);
  } else {
    const needsUpdate =
      table.name !== spec.name ||
      (table.description ?? "") !== (spec.description ?? "") ||
      table.rowSecurity !== spec.rowSecurity ||
      !table.enabled ||
      !sameStringSet(table.$permissions, wantedPermissions);

    if (needsUpdate) {
      table = await tables.updateTable({
        databaseId,
        tableId,
        name: spec.name,
        permissions: wantedPermissions,
        rowSecurity: spec.rowSecurity,
        enabled: true,
        description: spec.description ?? null,
      });
      console.log(`~ table ${tableKey} (${tableId}) metadata updated`);
    } else {
      console.log(`= table ${tableKey} (${tableId})`);
    }
  }

  await ensureColumns(tables, databaseId, tableId, tableKey, spec, table);
  await waitForColumns(tables, databaseId, tableId, tableKey, spec);
  await ensureIndexes(tables, databaseId, tableId, tableKey, spec, table);
  await waitForIndexes(tables, databaseId, tableId, tableKey, spec);
}

async function applySchema(tables: TablesDB, ids: AppwriteIds): Promise<void> {
  await ensureDatabase(tables, ids.databaseId);

  for (const tableKey of TABLE_KEYS) {
    await ensureTable(
      tables,
      ids.databaseId,
      ids.collections[tableKey],
      tableKey,
      TABLE_SPECS[tableKey],
    );
  }
}

function formatError(error: unknown): string {
  if (error instanceof Error) {
    const details = error as { code?: unknown; type?: unknown };
    const parts = [error.message];

    if (details.code !== undefined) {
      parts.push(`(code ${String(details.code)})`);
    }

    if (details.type !== undefined) {
      parts.push(`[${String(details.type)}]`);
    }

    return parts.join(" ");
  }

  return String(error);
}

async function main(): Promise<void> {
  // Load .env.local / .env the same way Next.js does.
  loadEnvConfig(process.cwd());

  const options = parseArgs(process.argv.slice(2));
  const ids = resolveAppwriteIds(process.env);
  validateTableSpecs();

  if (options.help) {
    console.log(HELP);
    return;
  }

  if (options.dryRun) {
    printDryRun(ids);
    return;
  }

  const env = parseSetupEnv();
  const client = new Client()
    .setEndpoint(env.NEXT_PUBLIC_APPWRITE_ENDPOINT)
    .setProject(env.NEXT_PUBLIC_APPWRITE_PROJECT_ID)
    .setKey(env.APPWRITE_SETUP_API_KEY);

  await applySchema(new TablesDB(client), ids);
  console.log("\nSchema is up to date.");
}

main().catch((error: unknown) => {
  console.error(`\nAppwrite schema setup failed: ${formatError(error)}`);
  process.exitCode = 1;
});
