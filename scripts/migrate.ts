import { setupDatabase } from "../lib/db/setup";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Connect a Neon database to this project first.");
  process.exit(1);
}
setupDatabase(url).then(
  () => console.log("Database migrated and seeded."),
  (e) => {
    console.error("Migration failed:", e);
    process.exit(1);
  },
);
