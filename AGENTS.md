# Employee Health & ID Card Management System

## Project Architecture

- **Frontend / Full-stack framework:** TanStack Start (SSR on Vite), React 19, Tailwind CSS v4, TanStack Router & React Query.
- **Backend & Database:** Pure direct Supabase (`https://<project-ref>.supabase.co`).
- **Database Migrations:** Pure PostgreSQL / Supabase SQL migrations stored in `supabase/migrations/`.
- **Security & RLS:** Native PostgreSQL Row Level Security with SECURITY DEFINER functions, scoped by `organization_id`.
