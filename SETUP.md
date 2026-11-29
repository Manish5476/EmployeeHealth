# Supabase Project Setup & GitHub Pages Deployment Guide

This guide covers all configurations outside of raw SQL migrations (Extensions, Auth, Storage Buckets, GitHub Pages setup, and Security Tradeoffs) required to stand up a brand-new Supabase project (Staging or Production) and deploy the static MediCard React SPA.

---

## 1. Architectural Model & Security Tradeoffs

MediCard is configured as a **pure static React SPA** hosted on **GitHub Pages**, communicating directly with PostgreSQL via Supabase's PostgREST APIs and Row-Level Security (RLS). There is **zero backend server code**, no Edge Functions, and no service-role key anywhere in client bundles or CI.

### Session Storage Tradeoff: `localStorage`

- **Context:** Because GitHub Pages provides static file hosting with no server runtime to handle HTTP-only cookie signing or exchange, authenticated Supabase sessions are persisted in browser `localStorage`.
- **Threat Mitigation:**
  1. **Strict Content-Security-Policy (CSP):** Delivered via `<meta http-equiv="Content-Security-Policy">` in `index.html`:
     ```html
     default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline';
     img-src 'self' data: blob: https://*.supabase.co; connect-src 'self' https://*.supabase.co
     wss://*.supabase.co; font-src 'self' data:; frame-ancestors 'none'; object-src 'none';
     ```
  2. **Zero `dangerouslySetInnerHTML`:** No unescaped user inputs are rendered into the DOM.
  3. **Zero Third-Party Scripts or Analytics:** No trackers, external CDNs, or telemetry libraries are loaded.
  4. **Minimal Pinned Dependencies:** All npm packages are locked via `package-lock.json`.
  5. **URL Fragment Security:** Emergency QR codes encode `https://<user>.github.io/<repo>/#/e/<token>`. Because fragments are client-only, raw tokens are never sent in HTTP headers or recorded in GitHub web server access logs.

---

## 2. PostgreSQL Extensions

The SQL migrations rely on these standard extensions. Verify they are enabled under **Database > Extensions**:

- `pgcrypto` (In `extensions` schema: used for `gen_random_bytes()`, `digest()` SHA-256 hashing, and cryptographic UUIDs).
- `pgtap` (Required for running PostgreSQL-native test suites).

---

## 3. Authentication Configuration

In the Supabase Dashboard under **Authentication**:

### A. Auth Providers & Email Confirmation

1. **Email Provider:** Must be enabled.
2. **Email Confirmation (Critical):** Must be turned **ON** in Production. The `claim_employee_profile()` function requires verified email claims (`auth.jwt() ->> 'email_verified' = 'true'`) to prevent unauthorized account takeover of pre-provisioned employee records.

### B. URL Configuration (GitHub Pages & Local)

- **Site URL:**
  - Local: `http://localhost:3000`
  - GitHub Pages: `https://<username>.github.io/<repo-name>/`
- **Redirect URLs (Allowlist):**
  - `http://localhost:3000/**`
  - `http://localhost:3000/#/**`
  - `https://<username>.github.io/<repo-name>/**`
  - `https://<username>.github.io/<repo-name>/#/**`

---

## 4. Storage Buckets & Policies

In **Storage > Buckets**, create the following two private buckets:

### 1. `employee-photos` (Private)

- **Purpose:** Stores employee profile pictures and ID badge photos.
- **Max file size:** `5 MB`
- **Allowed MIME types:** `image/jpeg, image/png, image/webp`
- **RLS Policies:**
  - **SELECT:** Authenticated users belonging to the same organization (`public.is_org_member(organization_id)`).
  - **INSERT/UPDATE:** The employee themselves (`auth.uid() = user_id`) or an Org Admin.

### 2. `health-documents` (Private)

- **Purpose:** Stores sensitive medical documents, prescriptions, and lab reports.
- **Max file size:** `15 MB`
- **Allowed MIME types:** `application/pdf, image/jpeg, image/png`
- **RLS Policies:**
  - **SELECT:** Strictly the record owner (`auth.uid() = owner_user_id`) with active consent, or Org Admin with an active logged reason in `admin_health_access_logs`.
  - **INSERT/UPDATE/DELETE:** Owner user only.

---

## 5. Bootstrap Checklist for a Brand-New Supabase Project

Follow these steps sequentially to initialize a fresh Supabase project:

1. **Create Supabase Project:**
   - Note Reference ID, URL, publishable key, service-role key, and database password.

2. **Configure Staging Environment (`.env.staging`):**

   ```ini
   SUPABASE_PROJECT_ID="<project-ref>"
   SUPABASE_URL="https://<project-ref>.supabase.co"
   SUPABASE_PUBLISHABLE_KEY="<publishable-anon-key>"
   VITE_SUPABASE_PROJECT_ID="<project-ref>"
   VITE_SUPABASE_URL="https://<project-ref>.supabase.co"
   VITE_SUPABASE_PUBLISHABLE_KEY="<publishable-anon-key>"
   SUPABASE_SERVICE_ROLE_KEY="<service-role-key>"
   DATABASE_URL="postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres"
   ```

3. **Apply Migrations Sequentially:**

   ```bash
   # 1. Baseline Schema (22 foundation tables)
   npx tsx scripts/apply-migration.ts supabase/migrations/20261129000000_baseline_schema.sql

   # 2. Stage A Schema & RLS (Scoped multi-tenancy, helper functions, audit trigger, 39 RLS policies)
   npx tsx scripts/apply-migration.ts supabase/migrations/20261129150000_stage_a_schema_and_rls.sql

   # 3. Stage B Token Engine & Grants (128-bit pgcrypto tokens, rate limiting, DPDP functions)
   npx tsx scripts/apply-migration.ts supabase/migrations/20261129160000_stage_b_token_engine_and_grants.sql
   ```

4. **Verify Schema & Security Boundary:**

   ```bash
   npm run verify-schema
   ```

   _Expected: `22/22 tables exist. Security Boundary: ALL PASSED ✅`_

5. **Run pgTAP and Vitest Test Suites:**
   ```bash
   npm run test:pgtap
   npm run test
   ```
   _Expected: 30/30 pgTAP tests passed; 39/39 Vitest tests passed._

---

## 6. GitHub Pages Deployment Setup

1. **Repository Settings on GitHub:**
   - Go to **Settings > Pages**.
   - Under **Build and deployment > Source**, select **GitHub Actions**.

2. **Repository Variables (Public):**
   - Go to **Settings > Secrets and variables > Actions > Variables** (NOT Secrets, as these are public bundle values):
     - `VITE_SUPABASE_URL`: `https://<project-ref>.supabase.co`
     - `VITE_SUPABASE_PUBLISHABLE_KEY`: `<publishable-anon-key>`
     - `VITE_BASE`: `/<repo-name>/` (e.g. `/EmployeeHealth/`)

3. **Trigger Deployment:**
   - Push to `main` branch or trigger manually via **Actions > Deploy MediCard Static SPA to GitHub Pages > Run workflow**.
   - The site will be live at `https://<username>.github.io/<repo-name>/`.

---

## 7. Physical Phone & Camera Verification Checklist

Before issuing physical cards, test the QR flow on an actual mobile device:

1. **Camera Recognition:**
   - Scan the physical or printed CR80 card QR code using default iOS Camera or Android Google Lens.
   - Confirm the prompt displays the full fragment URL: `https://<username>.github.io/<repo-name>/#/e/<token>`.
2. **Emergency Page Display:**
   - Confirm page loads without requiring any login.
   - Confirm blood group badge is immediately prominent at the top of the viewport.
   - Confirm allergies and critical conditions are displayed in high-contrast red/amber banners.
   - Tap an emergency contact number; confirm phone dialer opens with `tel:<number>`.
3. **Anti-Leak Verification:**
   - Scan an expired or revoked card; confirm identical generic "Profile Unavailable" screen appears without revealing patient name or existence.
   - Test scanning 11 times in rapid succession; confirm "Scan Limit Reached" throttling screen engages.
