import { testDatabaseUrl } from "./env";

process.env.DATABASE_URL = testDatabaseUrl();
delete process.env.DATABASE_URL_UNPOOLED;
process.env.SESSION_SECRET ??= "test-secret-test-secret-test-secret-test";
