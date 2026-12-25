import "dotenv/config";

/** Tests write a lot of junk, so they only ever run against a database named for it. */
export function testDatabaseUrl() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("Set TEST_DATABASE_URL to a separate Neon branch (or local Postgres). See the README.");
  if (url === process.env.DATABASE_URL && !process.env.TESTS_OWN_DATABASE_URL)
    throw new Error("TEST_DATABASE_URL must not be the same database as DATABASE_URL.");
  return url;
}
