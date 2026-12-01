// Opens the local SQLite database once, creates the tables and adds demo data.
// Every service gets the database through getDb(), so there is only one connection.

import * as SQLite from 'expo-sqlite';
import { SCHEMA_SQL } from './schema';
import { seedDatabase } from './seed';

export const DB_NAME = 'cityestate.db';

let dbPromise = null;

async function openAndPrepare() {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  // Foreign keys are off by default in SQLite; turn them on for this connection.
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync(SCHEMA_SQL);
  // Databases created before the profile photo existed: add the column.
  const columns = await db.getAllAsync('PRAGMA table_info(users)');
  if (!columns.some((c) => c.name === 'avatar')) await db.execAsync('ALTER TABLE users ADD COLUMN avatar TEXT;');
  // Demo databases created before the demo accounts were renamed: rename them, so that
  // logging in with the last name works without "Reset demo data".
  await db.runAsync("UPDATE users SET full_name = 'Amira Aiach' WHERE email = 'buyer@cityestate.com' AND full_name = 'Amira Khan'");
  await db.runAsync("UPDATE users SET full_name = 'Rob Beurlet' WHERE email = 'seller@cityestate.com' AND full_name = 'Rob Ahmed'");
  await seedDatabase(db);
  return db;
}

/** Returns the shared database connection, opening it on first use. */
export function getDb() {
  if (!dbPromise) {
    dbPromise = openAndPrepare().catch((err) => {
      dbPromise = null; // allow a retry if opening failed
      throw err;
    });
  }
  return dbPromise;
}

/** Used by the start-up screen to show "Connected to database". */
export async function getDatabaseInfo() {
  const db = await getDb();
  const tables = await db.getAllAsync(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
  );
  const counts = await db.getFirstAsync(
    `SELECT (SELECT COUNT(*) FROM users) AS users,
            (SELECT COUNT(*) FROM properties) AS properties,
            (SELECT COUNT(*) FROM offers) AS offers`
  );
  return { name: DB_NAME, tables: tables.map((t) => t.name), ...counts };
}

/**
 * Deletes everything and recreates the tables with the demo data.
 * Used by the "Reset demo data" button on the Profile screen.
 */
export async function resetDemoData() {
  const db = await getDb();
  const objects = await db.getAllAsync(
    "SELECT type, name FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%'"
  );
  await db.execAsync('PRAGMA foreign_keys = OFF;');
  for (const o of objects.filter((x) => x.type === 'view')) await db.execAsync(`DROP VIEW IF EXISTS ${o.name};`);
  for (const o of objects.filter((x) => x.type === 'table')) await db.execAsync(`DROP TABLE IF EXISTS ${o.name};`);
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync(SCHEMA_SQL);
  await seedDatabase(db);
}

/** Test helper: forget the open connection. */
export function resetDbForTests() {
  dbPromise = null;
}
