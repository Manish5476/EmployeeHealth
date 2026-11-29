# MediCard - Employee Health & ID Card Management App

A production-grade Employee Health and ID Card Management platform with emergency QR access, built directly on Supabase and TanStack Start.

## Core Features

- **Organization Employee Directory:** Track personal details, family members, and complete health details (blood group, allergies, chronic conditions, current medications, past surgeries, emergency contacts, insurance, doctor info).
- **Unique CR80 ID Badges:** Instant high-contrast QR generation, photo badges, and one-click PDF/print export.
- **Emergency Triage QR Access:** Scan QR code to access critical emergency profile (`/emergency/$token`) without requiring app installation or account login.
- **Privacy & Security (DPDP Act 2023):** Purpose limitation, consent management, data minimization, and audit-logged admin access.
- **Native Row-Level Security:** Strict PostgreSQL RLS policies with `SECURITY DEFINER` authorization helpers scoping data by `organization_id`.

## Tech Stack

- **Framework:** [TanStack Start](https://tanstack.com/start) (SSR on Vite)
- **UI & Styling:** React 19, Tailwind CSS v4, Lucide Icons, Shadcn UI
- **Database & Auth:** [Supabase](https://supabase.com) (Direct native connection)
- **State Management & Routing:** TanStack Query & TanStack Router
- **Testing:** Vitest

## Local Setup

1. **Install Dependencies:**

   ```sh
   npm install
   ```

2. **Configure Environment:**
   Copy `.env.example` to `.env` and fill in your direct Supabase credentials:

   ```sh
   VITE_SUPABASE_URL="https://<project-ref>.supabase.co"
   VITE_SUPABASE_PUBLISHABLE_KEY="<your-publishable-key>"
   SUPABASE_URL="https://<project-ref>.supabase.co"
   SUPABASE_PUBLISHABLE_KEY="<your-publishable-key>"
   ```

3. **Verify Database Connection:**

   ```sh
   npm run verify-schema
   ```

4. **Run Development Server:**

   ```sh
   npm run dev
   ```

5. **Run Tests:**
   ```sh
   npm run test
   ```
