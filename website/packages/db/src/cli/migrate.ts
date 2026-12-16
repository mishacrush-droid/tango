import { getDb, applySchemaMigrations } from "../client";

async function main() {
  const db = await getDb();
  await applySchemaMigrations(db);
  console.log("[db:migrate] PostgreSQL schema migrations applied successfully.");
}

main().catch((err) => {
  console.error("[db:migrate] Error:", err);
  process.exit(1);
});
