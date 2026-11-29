import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import { loadStagingConfigOrAbort } from "../../scripts/safety-guard";

describe("Staging Database RLS & Security Policy Tests", () => {
  let stagingConfig: ReturnType<typeof loadStagingConfigOrAbort>;
  let anonClient: SupabaseClient;
  let adminClient: SupabaseClient | null = null;
  let runSuffix: string;

  // Real multi-user authenticated clients
  let clientEmployeeA: SupabaseClient | null = null;
  let clientEmployeeB: SupabaseClient | null = null;
  let clientHrOrg1: SupabaseClient | null = null;
  let clientAdminOrg2: SupabaseClient | null = null;
  let clientSuperAdmin: SupabaseClient | null = null;
  let clientHospitalViewer: SupabaseClient | null = null;

  // Stored user IDs
  let userAId: string;
  let userBId: string;
  let hrOrg1Id: string;
  let adminOrg2Id: string;
  let superAdminId: string;
  let hospitalViewerId: string;

  const ORG1_ID = "00000000-0000-0000-0000-000000000001";
  const ORG2_ID = "00000000-0000-0000-0000-000000000002";
  const TEST_PASSWORD = "StagingTestPass123!#";

  beforeAll(async () => {
    stagingConfig = loadStagingConfigOrAbort();
    anonClient = createClient(stagingConfig.supabaseUrl, stagingConfig.supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false, storageKey: "anon-test-key" },
    });

    if (stagingConfig.supabaseServiceRoleKey) {
      adminClient = createClient(stagingConfig.supabaseUrl, stagingConfig.supabaseServiceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false, storageKey: "admin-test-key" },
      });

      // 1. Ensure test organizations exist
      await adminClient.from("organizations").upsert([
        { id: ORG1_ID, name: "Acme Staging Org 1", slug: "acme-staging-1" },
        { id: ORG2_ID, name: "Beta Staging Org 2", slug: "beta-staging-2" },
      ]);

      // Helper to create or fetch test user
      async function setupTestUser(email: string): Promise<string> {
        if (!adminClient) throw new Error("Admin client required");
        const { data: usersData } = await adminClient.auth.admin.listUsers();
        const existing = usersData?.users.find((u) => u.email === email);
        if (existing) {
          await adminClient.auth.admin.updateUserById(existing.id, {
            password: TEST_PASSWORD,
            email_confirm: true,
          });
          return existing.id;
        }
        const { data, error } = await adminClient.auth.admin.createUser({
          email,
          password: TEST_PASSWORD,
          email_confirm: true,
        });
        if (error || !data.user)
          throw new Error(`Failed to create test user ${email}: ${error?.message}`);
        return data.user.id;
      }

      runSuffix = Date.now().toString().slice(-6);
      const emailEmpA = `emp_a_${runSuffix}@staging-test.org`;
      const emailEmpB = `emp_b_${runSuffix}@staging-test.org`;
      const emailHrOrg1 = `hr_org1_${runSuffix}@staging-test.org`;
      const emailAdminOrg2 = `admin_org2_${runSuffix}@staging-test.org`;
      const emailSuperAdmin = `super_admin_${runSuffix}@staging-test.org`;
      const emailHospViewer = `hosp_viewer_${runSuffix}@staging-test.org`;

      userAId = await setupTestUser(emailEmpA);
      userBId = await setupTestUser(emailEmpB);
      hrOrg1Id = await setupTestUser(emailHrOrg1);
      adminOrg2Id = await setupTestUser(emailAdminOrg2);
      superAdminId = await setupTestUser(emailSuperAdmin);
      hospitalViewerId = await setupTestUser(emailHospViewer);

      // 2. Assign user roles
      await adminClient
        .from("user_roles")
        .delete()
        .in("user_id", [userAId, userBId, hrOrg1Id, adminOrg2Id, superAdminId, hospitalViewerId]);

      const { error: rolesError } = await adminClient.from("user_roles").insert([
        { user_id: userAId, role: "employee", organization_id: ORG1_ID },
        { user_id: userBId, role: "employee", organization_id: ORG1_ID },
        { user_id: hrOrg1Id, role: "admin", organization_id: ORG1_ID },
        { user_id: adminOrg2Id, role: "admin", organization_id: ORG2_ID },
        { user_id: superAdminId, role: "super_admin", organization_id: ORG1_ID },
        { user_id: hospitalViewerId, role: "hospital_viewer", organization_id: ORG1_ID },
      ]);
      if (rolesError) throw new Error(`Failed to assign user roles: ${rolesError.message}`);

      // 3. Authenticate clients to obtain real JWT sessions
      async function createAuthClient(email: string, storageKey: string): Promise<SupabaseClient> {
        const client = createClient(stagingConfig.supabaseUrl, stagingConfig.supabaseAnonKey, {
          auth: { persistSession: false, autoRefreshToken: false, storageKey },
        });
        const { error } = await client.auth.signInWithPassword({
          email,
          password: TEST_PASSWORD,
        });
        if (error) throw new Error(`Login failed for ${email}: ${error.message}`);
        return client;
      }

      clientEmployeeA = await createAuthClient(emailEmpA, "auth-emp-a");
      clientEmployeeB = await createAuthClient(emailEmpB, "auth-emp-b");
      clientHrOrg1 = await createAuthClient(emailHrOrg1, "auth-hr-org1");
      clientAdminOrg2 = await createAuthClient(emailAdminOrg2, "auth-admin-org2");
      clientSuperAdmin = await createAuthClient(emailSuperAdmin, "auth-super-admin");
      clientHospitalViewer = await createAuthClient(emailHospViewer, "auth-hosp-viewer");

      // 4. Seed initial records for testing
      const { error: empError } = await adminClient.from("employees").upsert(
        [
          {
            user_id: userAId,
            employee_id: `EMP-A-${runSuffix}`,
            full_name: "Employee Alice",
            email: emailEmpA,
            organization_id: ORG1_ID,
          },
          {
            user_id: userBId,
            employee_id: `EMP-B-${runSuffix}`,
            full_name: "Employee Bob",
            email: emailEmpB,
            organization_id: ORG1_ID,
          },
        ],
        { onConflict: "employee_id" },
      );
      if (empError) throw new Error(`Failed to seed employees: ${empError.message}`);

      await adminClient.from("consents").upsert({
        user_id: userAId,
        organization_id: ORG1_ID,
        health_data_consent: true,
        withdrawn_at: null,
      });

      await adminClient.from("medical_profiles").upsert({
        owner_user_id: userAId,
        organization_id: ORG1_ID,
        blood_group: "O+",
      });

      await adminClient.from("allergies").upsert({
        owner_user_id: userAId,
        organization_id: ORG1_ID,
        allergen: "Penicillin",
        severity: "severe",
      });

      await adminClient.from("conditions").upsert({
        owner_user_id: userAId,
        organization_id: ORG1_ID,
        condition_name: "Asthma",
      });

      await adminClient.from("medications").upsert({
        owner_user_id: userAId,
        organization_id: ORG1_ID,
        medication_name: "Albuterol Inhaler",
        dosage: "90mcg",
      });

      await adminClient.from("id_cards").upsert({
        employee_id: (
          await adminClient.from("employees").select("id").eq("user_id", userAId).single()
        ).data?.id,
        organization_id: ORG1_ID,
        card_number: "CR80-ALICE-1001",
        status: "active",
      });
    }
  }, 60000);

  // Assertion helper: Table MUST exist (not 404), and query must be empty or denied
  async function assertTableExistsAndDeniedOrEmpty(client: SupabaseClient, table: string) {
    const { data, error, status } = await client.from(table).select("*").limit(5);

    expect(status, `Table '${table}' is missing (HTTP 404)! Migration must be applied.`).not.toBe(
      404,
    );
    expect(error?.code, `Table '${table}' does not exist in schema cache!`).not.toBe("PGRST205");

    if (error) {
      expect(
        ["42501", "PGRST301", "PGRST116"].includes(error.code) || status === 401 || status === 403,
      ).toBe(true);
    } else {
      expect(data).toEqual([]);
    }
  }

  describe("1. Anonymous User Boundaries on Staging", () => {
    it("anon cannot read medical_profiles (table exists, 0 rows)", async () => {
      await assertTableExistsAndDeniedOrEmpty(anonClient, "medical_profiles");
    });

    it("anon cannot read employees (table exists, 0 rows)", async () => {
      await assertTableExistsAndDeniedOrEmpty(anonClient, "employees");
    });

    it("anon cannot read allergies (table exists, 0 rows)", async () => {
      await assertTableExistsAndDeniedOrEmpty(anonClient, "allergies");
    });

    it("anon cannot read conditions (table exists, 0 rows)", async () => {
      await assertTableExistsAndDeniedOrEmpty(anonClient, "conditions");
    });

    it("anon cannot read medications (table exists, 0 rows)", async () => {
      await assertTableExistsAndDeniedOrEmpty(anonClient, "medications");
    });

    it("anon cannot read id_cards (table exists, 0 rows)", async () => {
      await assertTableExistsAndDeniedOrEmpty(anonClient, "id_cards");
    });

    it("anon cannot read admin_health_access_logs (table exists, 0 rows)", async () => {
      await assertTableExistsAndDeniedOrEmpty(anonClient, "admin_health_access_logs");
    });

    it("anon cannot call rate limiter or admin logging RPCs", async () => {
      const { error } = await anonClient.rpc("check_and_increment_qr_rate_limit", {
        _ip: "127.0.0.1",
        _token_hash: "test",
      });
      expect(
        error,
        "Anon must be denied execution of check_and_increment_qr_rate_limit",
      ).not.toBeNull();
    });

    it("anon cannot insert into employees", async () => {
      const { error, status } = await anonClient.from("employees").insert({
        employee_id: "ILLEGAL-001",
        full_name: "Hacker Attempt",
        email: "hacker@evil.com",
      });
      expect(status).not.toBe(404);
      expect(error, "Anon insert into employees must be rejected by RLS").not.toBeNull();
    });
  });

  describe("2. Multi-User Boundary & Isolation Tests", () => {
    it("Employee A cannot read Employee B's medical profile or health records", async () => {
      if (!clientEmployeeA) return;
      const { data } = await clientEmployeeA
        .from("medical_profiles")
        .select("*")
        .eq("owner_user_id", userBId);
      expect(data).toEqual([]);
    });

    it("Employee A cannot update Employee B's records", async () => {
      if (!clientEmployeeA) return;
      const { error, data } = await clientEmployeeA
        .from("medical_profiles")
        .update({ blood_group: "AB-" })
        .eq("owner_user_id", userBId)
        .select();
      expect(data ?? []).toEqual([]);
      if (error) {
        expect(["42501", "PGRST301"].includes(error.code)).toBe(true);
      }
    });

    it("Employee A CAN read their own medical profile when consent is granted", async () => {
      if (!clientEmployeeA) return;
      const { data, error } = await clientEmployeeA
        .from("medical_profiles")
        .select("*")
        .eq("owner_user_id", userAId);
      expect(error).toBeNull();
      expect(data?.length).toBeGreaterThanOrEqual(1);
      expect(data?.[0].blood_group).toBe("O+");
    });

    it("Org 2 Admin cannot read anything from Org 1", async () => {
      if (!clientAdminOrg2) return;
      const { data: empData } = await clientAdminOrg2
        .from("employees")
        .select("*")
        .eq("organization_id", ORG1_ID);
      expect(empData).toEqual([]);

      const { data: idCards } = await clientAdminOrg2
        .from("id_cards")
        .select("*")
        .eq("organization_id", ORG1_ID);
      expect(idCards).toEqual([]);
    });

    it("HR in Org 1 cannot read health data without a logged reason", async () => {
      if (!clientHrOrg1) return;
      const { data } = await clientHrOrg1
        .from("medical_profiles")
        .select("*")
        .eq("owner_user_id", userAId);
      expect(data).toEqual([]);
    });

    it("HR in Org 1 CAN read health data after calling log_admin_health_access", async () => {
      if (!clientHrOrg1) return;
      // 1. Log specific access reason (>= 15 chars)
      const { error: rpcError } = await clientHrOrg1.rpc("log_admin_health_access", {
        _target_user_id: userAId,
        _reason: "Annual occupational health wellness checkup 2026",
      });
      expect(rpcError).toBeNull();

      // 2. Query medical profiles now that reason is logged
      const { data, error } = await clientHrOrg1
        .from("medical_profiles")
        .select("*")
        .eq("owner_user_id", userAId);
      expect(error).toBeNull();
      expect(data?.length).toBeGreaterThanOrEqual(1);
      expect(data?.[0].blood_group).toBe("O+");
    });

    it("HR in Org 1 CANNOT update or delete health data (read-only audit access)", async () => {
      if (!clientHrOrg1) return;
      const { data } = await clientHrOrg1
        .from("medical_profiles")
        .update({ blood_group: "B+" })
        .eq("owner_user_id", userAId)
        .select();
      expect(data ?? []).toEqual([]);
    });

    it("Consent withdrawal blocks HR access even with a logged reason", async () => {
      if (!clientHrOrg1 || !clientEmployeeA) return;
      // Alice withdraws health data consent
      await clientEmployeeA
        .from("consents")
        .update({ health_data_consent: false, withdrawn_at: new Date().toISOString() })
        .eq("user_id", userAId);

      // HR attempt to read is blocked
      const { data } = await clientHrOrg1
        .from("medical_profiles")
        .select("*")
        .eq("owner_user_id", userAId);
      expect(data).toEqual([]);

      // Restore consent for following tests
      await clientEmployeeA
        .from("consents")
        .update({ health_data_consent: true, withdrawn_at: null })
        .eq("user_id", userAId);
    });

    it("Super Admin needs a logged reason for health reads", async () => {
      if (!clientSuperAdmin) return;
      // Before logging reason: blocked
      const { data: initialData } = await clientSuperAdmin
        .from("medical_profiles")
        .select("*")
        .eq("owner_user_id", userAId);
      expect(initialData).toEqual([]);

      // Log access reason
      const { error: rpcError } = await clientSuperAdmin.rpc("log_admin_health_access", {
        _target_user_id: userAId,
        _reason: "Compliance audit and health safety investigation",
      });
      expect(rpcError).toBeNull();

      // After logging reason: allowed
      const { data: allowedData } = await clientSuperAdmin
        .from("medical_profiles")
        .select("*")
        .eq("owner_user_id", userAId);
      expect(allowedData?.length).toBeGreaterThanOrEqual(1);
    });

    it("Hospital viewer cannot read medical profiles directly through client", async () => {
      if (!clientHospitalViewer) return;
      const { data } = await clientHospitalViewer.from("medical_profiles").select("*");
      expect(data).toEqual([]);
    });
  });

  describe("3. Immutability & Anti-Escalation Safeguards", () => {
    it("nobody can update admin_health_access_logs (tamper-proof)", async () => {
      const client = clientSuperAdmin || anonClient;
      const { error } = await client
        .from("admin_health_access_logs")
        .update({ reason: "Tampered reason" })
        .eq("id", "00000000-0000-0000-0000-000000000001");
      expect(error, "Updates to audit log must be rejected by trigger/RLS").not.toBeNull();
    });

    it("nobody can delete from admin_health_access_logs (append-only)", async () => {
      const client = clientSuperAdmin || anonClient;
      const { error } = await client
        .from("admin_health_access_logs")
        .delete()
        .eq("id", "00000000-0000-0000-0000-000000000001");
      expect(error, "Deletes from audit log must be rejected by trigger/RLS").not.toBeNull();
    });

    it("users cannot elevate their own role in user_roles", async () => {
      if (!clientEmployeeA) return;
      const { error } = await clientEmployeeA.from("user_roles").insert({
        user_id: userAId,
        role: "super_admin",
        organization_id: ORG1_ID,
      });
      expect(error, "Users cannot insert roles for themselves").not.toBeNull();
    });
  });

  afterAll(async () => {
    if (adminClient && runSuffix) {
      await adminClient
        .from("employees")
        .delete()
        .in("employee_id", [`EMP-A-${runSuffix}`, `EMP-B-${runSuffix}`]);
    }
  });
});
