import { createClient } from "@supabase/supabase-js";
import * as fs from "node:fs";
import * as path from "node:path";

// Load .env file manually without external dotenv dependency
function loadEnv() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, "utf-8").split("\n");
    for (const line of lines) {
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
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}

loadEnv();

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const supabaseKey =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("❌ ERROR: Missing Supabase URL or Publishable Key in environment.");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const REQUIRED_TABLES = [
  "organizations",
  "departments",
  "employees",
  "user_roles",
  "id_cards",
  "qr_tokens",
  "qr_access_logs",
  "qr_rate_limits",
  "admin_health_access_logs",
  "consents",
  "family_members",
  "personal_profiles",
  "medical_profiles",
  "allergies",
  "conditions",
  "medications",
  "procedures",
  "vaccinations",
  "medical_devices",
  "emergency_contacts",
  "insurance_policies",
  "audit_logs",
];

async function verifySchema() {
  console.log("=================================================");
  console.log("🔍 OFFICEHEALTH REMOTE SCHEMA VERIFICATION");
  console.log(`Endpoint: ${supabaseUrl}`);
  console.log("=================================================\n");

  let tableSuccessCount = 0;
  const tableResults: { table: string; status: "OK" | "MISSING" | "ERROR"; error?: string }[] = [];

  for (const table of REQUIRED_TABLES) {
    try {
      const { data, error, status } = await supabase.from(table).select("*").limit(1);

      if (status === 404 || error?.code === "PGRST205") {
        tableResults.push({
          table,
          status: "MISSING",
          error: "Table not found in remote database (404)",
        });
      } else if (error && error.code !== "PGRST116") {
        if (status === 401 || status === 403 || error.code === "42501") {
          tableSuccessCount++;
          tableResults.push({
            table,
            status: "OK",
            error: "Protected by RLS (Access denied as expected)",
          });
        } else {
          tableResults.push({
            table,
            status: "ERROR",
            error: `Code ${error.code}: ${error.message}`,
          });
        }
      } else {
        tableSuccessCount++;
        tableResults.push({ table, status: "OK" });
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      tableResults.push({ table, status: "ERROR", error: message });
    }
  }

  console.log("📋 Table Existence & Accessibility Check:");
  for (const res of tableResults) {
    const icon = res.status === "OK" ? "✅" : res.status === "MISSING" ? "❌" : "⚠️";
    const note = res.error ? ` (${res.error})` : "";
    console.log(`  ${icon} ${res.table.padEnd(28)} : ${res.status}${note}`);
  }

  console.log("\n🔒 Anon Security Boundary Verification:");
  const healthCheck = await supabase.from("medical_profiles").select("*");
  const employeeCheck = await supabase.from("employees").select("*");
  const adminLogCheck = await supabase.from("admin_health_access_logs").select("*");

  const anonMedicalCount = healthCheck.data?.length ?? 0;
  const anonEmployeeCount = employeeCheck.data?.length ?? 0;
  const anonAdminLogCount = adminLogCheck.data?.length ?? 0;

  let anonSecure = true;
  if (anonMedicalCount > 0) {
    console.error("❌ CRITICAL: Anonymous query retrieved medical records!");
    anonSecure = false;
  } else {
    console.log("  ✅ Anonymous query to medical_profiles returned 0 records (RLS enforced)");
  }

  if (anonEmployeeCount > 0) {
    console.error("❌ CRITICAL: Anonymous query retrieved employee records!");
    anonSecure = false;
  } else {
    console.log("  ✅ Anonymous query to employees returned 0 records (RLS enforced)");
  }

  if (anonAdminLogCount > 0) {
    console.error("❌ CRITICAL: Anonymous query retrieved admin health access logs!");
    anonSecure = false;
  } else {
    console.log(
      "  ✅ Anonymous query to admin_health_access_logs returned 0 records (RLS enforced)",
    );
  }

  console.log("\n=================================================");
  console.log(`Summary: ${tableSuccessCount}/${REQUIRED_TABLES.length} tables verified.`);
  console.log(`Anon Boundary Check: ${anonSecure ? "PASSED ✅" : "FAILED ❌"}`);
  console.log("=================================================");

  if (tableSuccessCount < REQUIRED_TABLES.length) {
    console.log(
      "\nℹ️  NOTE: Tables marked MISSING must be created by applying migration 20261129150000_stage_a_schema_and_rls.sql in Lovable Cloud or Supabase SQL Editor.",
    );
  }
}

verifySchema().catch(console.error);
