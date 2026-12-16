import { getDb } from "../client";
import { resetAndSeedDemoDatabase } from "../seed-data";

async function main() {
  const db = await getDb();
  const seeded = await resetAndSeedDemoDatabase(db);
  console.log("[db:seed] Seeded Tango Stage 1 demonstration database:");
  console.log(`  - Freelancer persona: ${seeded.freelancerEmail}`);
  console.log(`  - Operations persona: ${seeded.opsEmail}`);
  console.log(`  - €12,000 30/40/30 séquestre ID: ${seeded.flagship12kSequestreId}`);
}

main().catch((err) => {
  console.error("[db:seed] Error:", err);
  process.exit(1);
});
