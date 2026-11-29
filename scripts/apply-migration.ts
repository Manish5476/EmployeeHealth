import postgres from "postgres";
import * as fs from "node:fs";
import * as path from "node:path";
import { loadStagingConfigOrAbort } from "./safety-guard";

const config = loadStagingConfigOrAbort();

if (!config.databaseUrl) {
  console.error("❌ FAILED: DATABASE_URL is required in .env.staging");
  process.exit(1);
}

const migrationFile =
  process.argv[2] || "supabase/migrations/20261129160000_stage_b_token_engine_and_grants.sql";
const fullPath = path.resolve(process.cwd(), migrationFile);

if (!fs.existsSync(fullPath)) {
  console.error(`❌ Migration file not found: ${fullPath}`);
  process.exit(1);
}

const sql = postgres(config.databaseUrl, { max: 1 });

async function run() {
  console.log(`Applying ${migrationFile} to staging...`);
  const content = fs.readFileSync(fullPath, "utf-8");
  await sql.unsafe(content);
  console.log(`✅ Successfully applied ${migrationFile} to staging!`);
  await sql.end();
}

run().catch(async (err) => {
  console.error("❌ Error applying migration:", err);
  await sql.end();
  process.exit(1);
});
