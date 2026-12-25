import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { connect } from "./index";
import { words } from "./schema";
import { WORD_ROWS } from "./words";

/** Applies migrations and seeds the word list. Safe to run repeatedly. */
export async function setupDatabase(url: string) {
  const { db, pool } = connect(url);
  try {
    await migrate(db, { migrationsFolder: "drizzle" });
    await db.insert(words).values(WORD_ROWS).onConflictDoNothing();
  } finally {
    await pool.end();
  }
}
