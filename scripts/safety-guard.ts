import * as fs from "node:fs";
import * as path from "node:path";

const FORBIDDEN_PRODUCTION_REF = "ewlwhbrkxtzullsuovix";

export interface StagingConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey?: string;
  supabaseProjectId?: string;
  databaseUrl?: string;
}

/**
 * Loads and enforces .env.staging target.
 * Aborts immediately if targeting the production project ref 'ewlwhbrkxtzullsuovix'.
 */
export function loadStagingConfigOrAbort(): StagingConfig {
  const stagingPath = path.resolve(process.cwd(), ".env.staging");

  if (!fs.existsSync(stagingPath)) {
    console.error("\n🛑 SAFETY GUARD TRIGGERED:");
    console.error("   .env.staging not found in workspace!");
    console.error(
      "   To protect production, tests and schema scripts MUST run against a dedicated staging project.",
    );
    console.error("   Create .env.staging with STAGING credentials.\n");
    throw new Error("Missing .env.staging: Aborting to protect production.");
  }

  const envLines = fs.readFileSync(stagingPath, "utf-8").split("\n");
  const stagingEnv: Record<string, string> = {};

  for (const line of envLines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx !== -1) {
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      stagingEnv[key] = val;
    }
  }

  const supabaseUrl =
    stagingEnv.VITE_SUPABASE_URL || stagingEnv.SUPABASE_URL || process.env.STAGING_SUPABASE_URL;
  const supabaseAnonKey =
    stagingEnv.VITE_SUPABASE_PUBLISHABLE_KEY ||
    stagingEnv.SUPABASE_PUBLISHABLE_KEY ||
    stagingEnv.SUPABASE_ANON_KEY;
  const supabaseProjectId = stagingEnv.VITE_SUPABASE_PROJECT_ID || stagingEnv.SUPABASE_PROJECT_ID;
  const supabaseServiceRoleKey =
    stagingEnv.SUPABASE_SERVICE_ROLE_KEY || process.env.STAGING_SUPABASE_SERVICE_ROLE_KEY;
  const databaseUrl = stagingEnv.DATABASE_URL;

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error(
      "🛑 SAFETY GUARD TRIGGERED: .env.staging is missing SUPABASE_URL or SUPABASE_PUBLISHABLE_KEY.",
    );
    throw new Error("Incomplete .env.staging: Aborting.");
  }

  // CRITICAL PRODUCTION SAFETY CHECK
  if (
    supabaseUrl.includes(FORBIDDEN_PRODUCTION_REF) ||
    (supabaseProjectId && supabaseProjectId.includes(FORBIDDEN_PRODUCTION_REF)) ||
    (databaseUrl && databaseUrl.includes(FORBIDDEN_PRODUCTION_REF))
  ) {
    console.error("\n🚨 CRITICAL SECURITY ALERT: PRODUCTION DATABASE DETECTED!");
    console.error(
      `   The URL '${supabaseUrl}' contains production project ref '${FORBIDDEN_PRODUCTION_REF}'.`,
    );
    console.error("   Execution has been immediately aborted to prevent production mutation.\n");
    process.exit(1);
  }

  return {
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    supabaseProjectId,
    databaseUrl,
  };
}
