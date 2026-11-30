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

function buildIpv4PoolerUrl(dbUrl: string, projectRef?: string): string | null {
  if (!projectRef) return null;
  try {
    const parsed = new URL(dbUrl);
    const password = parsed.password;
    return `postgresql://postgres.${projectRef}:${password}@aws-1-ap-south-1.pooler.supabase.com:5432/postgres`;
  } catch {
    return null;
  }
}

async function run() {
  console.log(`Applying ${migrationFile} to staging...`);
  const content = fs.readFileSync(fullPath, "utf-8");

  const sql = postgres(config.databaseUrl!, { max: 1 });
  try {
    await sql.unsafe(content);
    await sql.end();
    console.log(`✅ Successfully applied ${migrationFile} to staging!`);
    return;
  } catch (err: unknown) {
    await sql.end().catch(() => {});
    const code = (err as { code?: string })?.code;
    if (code !== "ENOTFOUND" && code !== "EAI_AGAIN") {
      throw err;
    }
    const poolerUrl = buildIpv4PoolerUrl(config.databaseUrl!, config.supabaseProjectId);
    if (!poolerUrl) throw err;

    console.log("⚠️ Direct IPv6 DB host unreachable; connecting via IPv4 Session Pooler...");
    const poolSql = postgres(poolerUrl, { max: 1 });
    try {
      await poolSql.unsafe(content);
      await poolSql.end();
      console.log(`✅ Successfully applied ${migrationFile} to staging via IPv4 Pooler!`);
    } catch (poolErr) {
      await poolSql.end().catch(() => {});
      throw poolErr;
    }
  }
}

run().catch((err) => {
  console.error("❌ Error applying migration:", err);
  process.exit(1);
});
