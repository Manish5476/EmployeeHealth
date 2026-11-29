import postgres from "postgres";
import * as fs from "node:fs";
import * as path from "node:path";
import { loadStagingConfigOrAbort } from "./safety-guard";

let config: ReturnType<typeof loadStagingConfigOrAbort>;

try {
  config = loadStagingConfigOrAbort();
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}

const dbUrl = config.databaseUrl;

async function runPgTap() {
  console.log("=================================================");
  console.log("🐘 Direct Staging Supabase pgTAP Test Runner");
  console.log("=================================================");

  if (!dbUrl) {
    console.error("❌ FAILED: DATABASE_URL is not defined in .env.staging.");
    console.error("   Direct PostgreSQL connection string to STAGING is required to run pgTAP.");
    process.exit(1);
  }

  const sqlFile = path.resolve(process.cwd(), "supabase/tests/stage_a_rls_pgtap.sql");
  if (!fs.existsSync(sqlFile)) {
    console.error(`❌ FAILED: pgTAP test file not found at ${sqlFile}`);
    process.exit(1);
  }

  const sqlContent = fs.readFileSync(sqlFile, "utf-8");
  const sql = postgres(dbUrl, { max: 1 });

  try {
    console.log("Connecting directly to Staging PostgreSQL and executing pgTAP suite...");
    const results = await sql.unsafe(sqlContent);
    console.log("pgTAP raw results:\n", results);
    await sql.end();
  } catch (err: unknown) {
    console.error("❌ pgTAP Execution Error:", err);
    await sql.end();
    process.exit(1);
  }
}

runPgTap();
