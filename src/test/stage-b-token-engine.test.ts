import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { loadStagingConfigOrAbort } from "../../scripts/safety-guard";

describe("Stage B Token Engine & Privileged RPC Tests", () => {
  let stagingConfig: ReturnType<typeof loadStagingConfigOrAbort>;
  let anonClient: SupabaseClient;
  let adminClient: SupabaseClient;
  let clientHrOrg1: SupabaseClient;
  let clientEmpA: SupabaseClient;

  let empAEmployeeId: string;
  let empAUserId: string;
  let rawIssuedToken: string;

  const ORG1_ID = "00000000-0000-0000-0000-000000000001";
  const TEST_PASSWORD = "StagingTestPass123!#";

  beforeAll(async () => {
    stagingConfig = loadStagingConfigOrAbort();
    anonClient = createClient(stagingConfig.supabaseUrl, stagingConfig.supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false, storageKey: "anon-stage-b" },
    });
    adminClient = createClient(stagingConfig.supabaseUrl, stagingConfig.supabaseServiceRoleKey!, {
      auth: { persistSession: false, autoRefreshToken: false, storageKey: "admin-stage-b" },
    });

    const RUN_SUFFIX = Date.now().toString().slice(-6);
    const emailEmpA = `b_emp_${RUN_SUFFIX}@staging-test.org`;
    const emailHr = `b_hr_${RUN_SUFFIX}@staging-test.org`;

    // 1. Create test users
    const { data: uA } = await adminClient.auth.admin.createUser({
      email: emailEmpA,
      password: TEST_PASSWORD,
      email_confirm: true,
    });
    empAUserId = uA.user!.id;

    const { data: uHr } = await adminClient.auth.admin.createUser({
      email: emailHr,
      password: TEST_PASSWORD,
      email_confirm: true,
    });
    const hrUserId = uHr.user!.id;

    // 2. Assign roles
    await adminClient.from("user_roles").delete().in("user_id", [empAUserId, hrUserId]);
    await adminClient.from("user_roles").insert([
      { user_id: empAUserId, role: "employee", organization_id: ORG1_ID },
      { user_id: hrUserId, role: "admin", organization_id: ORG1_ID },
    ]);

    // 3. Seed Employee record
    const { data: empRecord } = await adminClient
      .from("employees")
      .insert({
        user_id: empAUserId,
        employee_id: `B-EMP-${RUN_SUFFIX}`,
        full_name: "Alice StageB",
        email: emailEmpA,
        organization_id: ORG1_ID,
        department: "Cardiology",
        designation: "Nurse",
      })
      .select()
      .single();
    empAEmployeeId = empRecord!.id;

    // 4. Seed Health profile & consent
    await adminClient.from("consents").insert({
      user_id: empAUserId,
      organization_id: ORG1_ID,
      health_data_consent: true,
    });

    const { data: medProfile, error: medErr } = await adminClient
      .from("medical_profiles")
      .insert({
        owner_user_id: empAUserId,
        blood_group: "O-",
      })
      .select()
      .single();
    if (medErr) throw medErr;

    const { error: allergyErr } = await adminClient.from("allergies").insert({
      owner_user_id: empAUserId,
      medical_profile_id: medProfile.id,
      kind: "other",
      allergen: "Latex",
      severity: "severe",
    });
    if (allergyErr) throw allergyErr;

    // 5. Sign in clients
    clientHrOrg1 = createClient(stagingConfig.supabaseUrl, stagingConfig.supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false, storageKey: "auth-b-hr" },
    });
    await clientHrOrg1.auth.signInWithPassword({ email: emailHr, password: TEST_PASSWORD });

    clientEmpA = createClient(stagingConfig.supabaseUrl, stagingConfig.supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false, storageKey: "auth-b-emp" },
    });
    await clientEmpA.auth.signInWithPassword({ email: emailEmpA, password: TEST_PASSWORD });
  }, 60000);

  it("1. HR Org Admin can issue a 128-bit random QR token", async () => {
    const { data, error } = await clientHrOrg1.rpc("issue_qr_token", {
      _employee_id: empAEmployeeId,
    });

    expect(error).toBeNull();
    expect(data).toHaveProperty("raw_token");
    expect(data.raw_token).toHaveLength(32); // 16 bytes = 32 hex chars (128-bit)
    expect(data).toHaveProperty("token_hash");
    rawIssuedToken = data.raw_token;

    // Verify raw token is NOT stored in the database, only the SHA-256 hash
    const { data: dbTokens } = await adminClient
      .from("qr_tokens")
      .select("*")
      .eq("id", data.token_id)
      .single();
    expect(dbTokens.token_hash).toBe(data.token_hash);
    expect(JSON.stringify(dbTokens)).not.toContain(rawIssuedToken);
  });

  it("2. Anon can resolve emergency token and receives data-minimized whitelisted payload", async () => {
    const { data, error } = await anonClient.rpc("resolve_emergency_token", {
      _token: rawIssuedToken,
    });

    expect(error).toBeNull();
    expect(data.status).toBe("active");
    expect(data.employee.full_name).toBe("Alice StageB");
    expect(data.medical.blood_group).toBe("O-");
    expect(data.medical.allergies[0].allergen).toBe("Latex");

    // Must NOT leak sensitive or unwhitelisted columns (user_id, raw tokens, timestamps, etc.)
    expect(data).not.toHaveProperty("user_id");
    expect(data).not.toHaveProperty("id");
  });

  it("3. Unknown / invalid token returns identical generic 'unavailable' payload", async () => {
    const { data, error } = await anonClient.rpc("resolve_emergency_token", {
      _token: "00000000000000000000000000000000",
    });

    expect(error).toBeNull();
    expect(data).toEqual({
      status: "unavailable",
      message: "Emergency profile is unavailable or inactive.",
    });
  });

  it("4. Reissue invalidates previous token and generates new token", async () => {
    // Reissue token
    const { data: reissued, error } = await clientHrOrg1.rpc("issue_qr_token", {
      _employee_id: empAEmployeeId,
    });
    expect(error).toBeNull();
    const newRawToken = reissued.raw_token;
    expect(newRawToken).not.toBe(rawIssuedToken);

    // Old token must now return generic unavailable
    const { data: oldResolve } = await anonClient.rpc("resolve_emergency_token", {
      _token: rawIssuedToken,
    });
    expect(oldResolve.status).toBe("unavailable");

    // New token resolves active
    const { data: newResolve } = await anonClient.rpc("resolve_emergency_token", {
      _token: newRawToken,
    });
    expect(newResolve.status).toBe("active");
  });

  it("5. Consent withdrawal immediately causes emergency profile to return generic unavailable", async () => {
    // Alice withdraws health data consent
    await clientEmpA
      .from("consents")
      .update({ health_data_consent: false })
      .eq("user_id", empAUserId);

    // Issue a fresh token or use active
    const { data: issued } = await clientHrOrg1.rpc("issue_qr_token", {
      _employee_id: empAEmployeeId,
    });

    // Scan attempt must return generic unavailable (no hint employee exists)
    const { data: resolveResult } = await anonClient.rpc("resolve_emergency_token", {
      _token: issued.raw_token,
    });
    expect(resolveResult).toEqual({
      status: "unavailable",
      message: "Emergency profile is unavailable or inactive.",
    });
  });

  it(
    "6. Rate limiting enforces request throttling",
    async () => {
    // Blast 12 requests in rapid succession
    let rateLimited = false;
    for (let i = 0; i < 12; i++) {
      const { data } = await anonClient.rpc("resolve_emergency_token", {
        _token: "rapid_scan_brute_force_token_attempt",
      });
      if (data?.status === "rate_limited") {
        rateLimited = true;
        break;
      }
    }
    expect(rateLimited).toBe(true);

    // Clean up rate limit block so subsequent test runs start clean
    await adminClient
      .from("qr_rate_limits")
      .delete()
      .neq("id", "00000000-0000-0000-0000-000000000000");
  }, 20000);

  it("7. DPDP export_my_data returns complete personal archive for authenticated user", async () => {
    const { data, error } = await clientEmpA.rpc("export_my_data");
    expect(error).toBeNull();
    expect(data.user_id).toBe(empAUserId);
    expect(data.medical_profile.blood_group).toBe("O-");
    expect(data.employee.full_name).toBe("Alice StageB");
  });

  afterAll(async () => {
    if (adminClient && empAEmployeeId) {
      await adminClient.from("qr_tokens").delete().eq("employee_id", empAEmployeeId);
      await adminClient.from("id_cards").delete().eq("employee_id", empAEmployeeId);
      await adminClient.from("employees").delete().eq("id", empAEmployeeId);
    }
  });
});
