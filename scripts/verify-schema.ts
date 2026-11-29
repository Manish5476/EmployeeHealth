import { createClient } from "@supabase/supabase-js";
import { loadStagingConfigOrAbort } from "./safety-guard";

let config: ReturnType<typeof loadStagingConfigOrAbort>;

try {
  config = loadStagingConfigOrAbort();
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}

const supabase = createClient(config.supabaseUrl, config.supabaseAnonKey, {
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
  console.log("🔍 STAGING SUPABASE SCHEMA VERIFICATION");
  console.log(`Endpoint: ${config.supabaseUrl}`);
  console.log("=================================================\n");

  const tableStatus = new Map<string, { exists: boolean; status: number; message?: string }>();
  let hasMissingTables = false;

  console.log("📋 Checking Table Existence on Staging:");
  for (const table of REQUIRED_TABLES) {
    try {
      const { error, status } = await supabase.from(table).select("*").limit(1);

      if (status === 404 || error?.code === "PGRST205") {
        hasMissingTables = true;
        tableStatus.set(table, {
          exists: false,
          status: 404,
          message: "Missing in schema cache (404)",
        });
        console.log(`  ❌ ${table.padEnd(28)} : MISSING (404 Not Found)`);
      } else if (error && (status === 401 || status === 403 || error.code === "42501")) {
        tableStatus.set(table, { exists: true, status, message: "Exists (Protected by RLS)" });
        console.log(`  ✅ ${table.padEnd(28)} : EXISTS (RLS active, status ${status})`);
      } else if (!error || status === 200) {
        tableStatus.set(table, { exists: true, status: 200, message: "Exists" });
        console.log(`  ✅ ${table.padEnd(28)} : EXISTS (HTTP 200)`);
      } else {
        hasMissingTables = true;
        tableStatus.set(table, {
          exists: false,
          status,
          message: `Error ${error.code}: ${error.message}`,
        });
        console.log(`  ❌ ${table.padEnd(28)} : ERROR (${error.code}: ${error.message})`);
      }
    } catch (err: unknown) {
      hasMissingTables = true;
      const message = err instanceof Error ? err.message : String(err);
      tableStatus.set(table, { exists: false, status: 500, message });
      console.log(`  ❌ ${table.padEnd(28)} : FETCH ERROR (${message})`);
    }
  }

  console.log("\n🔒 Anon Security Boundary Verification on Staging:");
  let anonSecurityPassed = true;

  const testTables = ["medical_profiles", "employees", "admin_health_access_logs", "id_cards"];

  for (const table of testTables) {
    const meta = tableStatus.get(table);
    if (!meta?.exists) {
      console.log(
        `  ❌ ${table.padEnd(28)} : FAILED — Table is missing in staging DB, security cannot be verified!`,
      );
      anonSecurityPassed = false;
      continue;
    }

    const res = await supabase.from(table).select("*");
    const count = res.data?.length ?? 0;

    if (count > 0) {
      console.log(`  ❌ ${table.padEnd(28)} : FAILED — Anonymous client leaked ${count} records!`);
      anonSecurityPassed = false;
    } else {
      console.log(
        `  ✅ ${table.padEnd(28)} : PASSED — Table exists and returned 0 records to anonymous caller`,
      );
    }
  }

  console.log("\n=================================================");
  const verifiedCount = Array.from(tableStatus.values()).filter((v) => v.exists).length;
  console.log(`Table Verification: ${verifiedCount}/${REQUIRED_TABLES.length} tables exist.`);
  console.log(
    `Security Boundary : ${anonSecurityPassed && !hasMissingTables ? "ALL PASSED ✅" : "FAILED ❌"}`,
  );
  console.log("=================================================");

  if (hasMissingTables || !anonSecurityPassed) {
    console.error(
      "\n❌ SCHEMA MISMATCH: Staging database is missing required migrations. Apply migrations to staging before continuing.",
    );
    process.exit(1);
  }
}

verifySchema().catch((err) => {
  console.error("Verification crashed:", err);
  process.exit(1);
});
