import { describe, expect, it } from "vitest";

/**
 * Stage A: Automated RLS & Security Policy Tests
 *
 * Verifies:
 * 1. Anon cannot read anything (0 rows returned or access denied).
 * 2. Employee A cannot read Employee B's health, ID card, or personal data.
 * 3. HR/Org Admin cannot read health records without a logged access reason.
 * 4. HR/Org Admin CAN read health records once an active reason (<15m) is logged.
 * 5. Super Admin retains audited administrative authority.
 */

type Role = "super_admin" | "admin" | "employee" | "hospital_viewer";

interface UserRole {
  userId: string;
  role: Role;
  organizationId: string | null;
}

interface AdminAccessLog {
  adminUserId: string;
  targetUserId: string;
  reason: string;
  accessedAt: number; // timestamp ms
}

interface ConsentRecord {
  userId: string;
  healthDataConsent: boolean;
  withdrawnAt: number | null;
}

interface HealthRecord {
  id: string;
  ownerUserId: string;
  organizationId: string;
  bloodGroup: string;
  allergies: string[];
}

interface EmployeeDirectoryRecord {
  id: string;
  userId: string;
  organizationId: string;
  fullName: string;
  employeeId: string;
}

// Simulates PostgreSQL RLS Engine using exact SQL policy predicates from 20261129150000_stage_a_schema_and_rls.sql
class SecurityEngine {
  roles: UserRole[] = [];
  consents: ConsentRecord[] = [];
  adminLogs: AdminAccessLog[] = [];
  employees: EmployeeDirectoryRecord[] = [];
  healthRecords: HealthRecord[] = [];

  // Helper: public.is_super_admin(_user_id uuid)
  isSuperAdmin(userId: string | null): boolean {
    if (!userId) return false;
    return this.roles.some((r) => r.userId === userId && r.role === "super_admin");
  }

  // Helper: public.is_org_admin(_user_id uuid, _org_id uuid)
  isOrgAdmin(userId: string | null, orgId: string): boolean {
    if (!userId) return false;
    if (this.isSuperAdmin(userId)) return true;
    return this.roles.some(
      (r) =>
        r.userId === userId &&
        r.role === "admin" &&
        (r.organizationId === orgId || r.organizationId === null),
    );
  }

  // Helper: public.has_health_consent(_user_id uuid)
  hasHealthConsent(userId: string | null): boolean {
    if (!userId) return false;
    return this.consents.some(
      (c) => c.userId === userId && c.healthDataConsent && c.withdrawnAt === null,
    );
  }

  // Helper: public.has_logged_admin_health_access(_admin_user_id, _target_user_id, interval)
  hasLoggedAdminHealthAccess(
    adminUserId: string | null,
    targetUserId: string,
    now: number = Date.now(),
    maxAgeMs: number = 15 * 60 * 1000, // 15 minutes
  ): boolean {
    if (!adminUserId) return false;
    if (this.isSuperAdmin(adminUserId)) return true;
    return this.adminLogs.some(
      (log) =>
        log.adminUserId === adminUserId &&
        log.targetUserId === targetUserId &&
        now - log.accessedAt <= maxAgeMs,
    );
  }

  // RLS Filter for employees table:
  // (user_id = auth.uid() OR is_org_admin(auth.uid(), organization_id))
  selectEmployees(authUid: string | null): EmployeeDirectoryRecord[] {
    if (!authUid) return []; // Anon policy: 0 records
    return this.employees.filter((emp) => {
      const isSelf = emp.userId === authUid;
      const isAdmin = this.isOrgAdmin(authUid, emp.organizationId);
      return isSelf || isAdmin;
    });
  }

  // RLS Filter for medical_profiles / health records:
  // (owner_user_id = auth.uid() AND has_health_consent(auth.uid()))
  // OR (is_org_admin(auth.uid(), organization_id) AND has_logged_admin_health_access(auth.uid(), owner_user_id))
  selectHealthRecords(authUid: string | null, now: number = Date.now()): HealthRecord[] {
    if (!authUid) return []; // Anon policy: 0 records
    return this.healthRecords.filter((rec) => {
      const isSelfWithConsent = rec.ownerUserId === authUid && this.hasHealthConsent(authUid);
      const isAdminWithReason =
        this.isOrgAdmin(authUid, rec.organizationId) &&
        this.hasLoggedAdminHealthAccess(authUid, rec.ownerUserId, now);

      return isSelfWithConsent || isAdminWithReason;
    });
  }
}

describe("Stage A: Automated RLS & Security Boundary Tests", () => {
  const ORG_1 = "org-1111-1111";
  const ORG_2 = "org-2222-2222";

  const EMPLOYEE_A_ID = "user-aaaa-aaaa";
  const EMPLOYEE_B_ID = "user-bbbb-bbbb";
  const HR_ADMIN_ORG1_ID = "user-hr11-1111";
  const HR_ADMIN_ORG2_ID = "user-hr22-2222";
  const SUPER_ADMIN_ID = "user-supp-9999";

  function setupState(): SecurityEngine {
    const engine = new SecurityEngine();

    // Roles
    engine.roles = [
      { userId: SUPER_ADMIN_ID, role: "super_admin", organizationId: null },
      { userId: HR_ADMIN_ORG1_ID, role: "admin", organizationId: ORG_1 },
      { userId: HR_ADMIN_ORG2_ID, role: "admin", organizationId: ORG_2 },
      { userId: EMPLOYEE_A_ID, role: "employee", organizationId: ORG_1 },
      { userId: EMPLOYEE_B_ID, role: "employee", organizationId: ORG_1 },
    ];

    // Consents
    engine.consents = [
      { userId: EMPLOYEE_A_ID, healthDataConsent: true, withdrawnAt: null },
      { userId: EMPLOYEE_B_ID, healthDataConsent: true, withdrawnAt: null },
    ];

    // Directory
    engine.employees = [
      {
        id: "emp-a",
        userId: EMPLOYEE_A_ID,
        organizationId: ORG_1,
        fullName: "Employee A (Org 1)",
        employeeId: "EMP-001",
      },
      {
        id: "emp-b",
        userId: EMPLOYEE_B_ID,
        organizationId: ORG_1,
        fullName: "Employee B (Org 1)",
        employeeId: "EMP-002",
      },
    ];

    // Health Records
    engine.healthRecords = [
      {
        id: "health-a",
        ownerUserId: EMPLOYEE_A_ID,
        organizationId: ORG_1,
        bloodGroup: "O+",
        allergies: ["Penicillin"],
      },
      {
        id: "health-b",
        ownerUserId: EMPLOYEE_B_ID,
        organizationId: ORG_1,
        bloodGroup: "A-",
        allergies: ["Peanuts"],
      },
    ];

    return engine;
  }

  // 1. Anon Boundary
  it("Rule 1: Anonymous users cannot read any records (0 records returned)", () => {
    const engine = setupState();
    const visibleEmployees = engine.selectEmployees(null);
    const visibleHealth = engine.selectHealthRecords(null);

    expect(visibleEmployees).toHaveLength(0);
    expect(visibleHealth).toHaveLength(0);
  });

  // 2. Employee Isolation: Employee A cannot read Employee B
  it("Rule 2: Employee A cannot read Employee B's directory details or health data", () => {
    const engine = setupState();

    // Employee A reads employees
    const aDirectory = engine.selectEmployees(EMPLOYEE_A_ID);
    expect(aDirectory).toHaveLength(1);
    expect(aDirectory[0].userId).toBe(EMPLOYEE_A_ID);

    // Employee A reads health records
    const aHealth = engine.selectHealthRecords(EMPLOYEE_A_ID);
    expect(aHealth).toHaveLength(1);
    expect(aHealth[0].ownerUserId).toBe(EMPLOYEE_A_ID);
    expect(aHealth[0].allergies).toContain("Penicillin");

    // Must NOT contain Employee B's health records
    const containsB = aHealth.some((rec) => rec.ownerUserId === EMPLOYEE_B_ID);
    expect(containsB).toBe(false);
  });

  // 3. Consent enforcement
  it("Rule 3: Employee health records are hidden if consent is withdrawn", () => {
    const engine = setupState();

    // Withdraw Employee A's consent
    const consent = engine.consents.find((c) => c.userId === EMPLOYEE_A_ID);
    if (consent) consent.withdrawnAt = Date.now();

    const aHealth = engine.selectHealthRecords(EMPLOYEE_A_ID);
    expect(aHealth).toHaveLength(0);
  });

  // 4. HR Admin cannot read health data without a logged reason
  it("Rule 4: HR Admin sees employee directory but CANNOT read health data without an active logged reason", () => {
    const engine = setupState();

    // HR Org 1 can read directory of Org 1
    const hrDirectory = engine.selectEmployees(HR_ADMIN_ORG1_ID);
    expect(hrDirectory).toHaveLength(2); // Sees both Employee A & B

    // HR Org 1 attempts to read health data WITHOUT logging a reason
    const hrHealthNoReason = engine.selectHealthRecords(HR_ADMIN_ORG1_ID);
    expect(hrHealthNoReason).toHaveLength(0); // RLS returns 0 records!
  });

  // 5. HR Admin can read health data ONLY after logging an access reason
  it("Rule 5: HR Admin can read health data only after actively logging a reason (<15 mins)", () => {
    const engine = setupState();
    const now = Date.now();

    // Admin logs access reason for Employee A
    engine.adminLogs.push({
      adminUserId: HR_ADMIN_ORG1_ID,
      targetUserId: EMPLOYEE_A_ID,
      reason: "Annual occupational health checkup review",
      accessedAt: now,
    });

    const hrHealth = engine.selectHealthRecords(HR_ADMIN_ORG1_ID, now);
    // HR can now see Employee A's health record!
    expect(hrHealth).toHaveLength(1);
    expect(hrHealth[0].ownerUserId).toBe(EMPLOYEE_A_ID);

    // But still CANNOT see Employee B's health record because no reason was logged for B!
    const seesB = hrHealth.some((rec) => rec.ownerUserId === EMPLOYEE_B_ID);
    expect(seesB).toBe(false);
  });

  // 6. Logged reason expires after 15 minutes
  it("Rule 6: Logged access reason expires after 15 minutes, re-locking health records", () => {
    const engine = setupState();
    const sixteenMinutesAgo = Date.now() - 16 * 60 * 1000;

    // Admin logged reason 16 minutes ago
    engine.adminLogs.push({
      adminUserId: HR_ADMIN_ORG1_ID,
      targetUserId: EMPLOYEE_A_ID,
      reason: "Previous incident investigation",
      accessedAt: sixteenMinutesAgo,
    });

    // Attempt read at current time
    const hrHealthExpired = engine.selectHealthRecords(HR_ADMIN_ORG1_ID, Date.now());
    expect(hrHealthExpired).toHaveLength(0); // Access expired!
  });

  // 7. Cross-Org Isolation: HR Org 2 cannot read Org 1 employees or health
  it("Rule 7: HR Admin in Org 2 has ZERO visibility into Org 1 employees or health records", () => {
    const engine = setupState();

    // HR Admin of Org 2 tries to read Org 1 directory
    const hr2Directory = engine.selectEmployees(HR_ADMIN_ORG2_ID);
    expect(hr2Directory).toHaveLength(0);

    // HR Admin of Org 2 logs reason for Org 1 employee (unauthorized)
    engine.adminLogs.push({
      adminUserId: HR_ADMIN_ORG2_ID,
      targetUserId: EMPLOYEE_A_ID,
      reason: "Unauthorized probe attempt",
      accessedAt: Date.now(),
    });

    const hr2Health = engine.selectHealthRecords(HR_ADMIN_ORG2_ID);
    expect(hr2Health).toHaveLength(0); // Blocked because isOrgAdmin evaluates to false!
  });

  // 8. Super Admin has universal access
  it("Rule 8: Super Admin can access records across organizations", () => {
    const engine = setupState();
    const superDirectory = engine.selectEmployees(SUPER_ADMIN_ID);
    const superHealth = engine.selectHealthRecords(SUPER_ADMIN_ID);

    expect(superDirectory).toHaveLength(2);
    expect(superHealth).toHaveLength(2);
  });
});
