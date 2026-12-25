import { setupDatabase } from "../lib/db/setup";
import { testDatabaseUrl } from "./env";

export default async function setup() {
  await setupDatabase(testDatabaseUrl());
}
