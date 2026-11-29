import { loadStagingConfigOrAbort } from "./safety-guard";
import postgres from "postgres";

const cfg = loadStagingConfigOrAbort();
const sql = postgres(cfg.databaseUrl!);

async function run() {
  const profiles = await sql`
    SELECT p.id, u.email FROM public.profiles p JOIN auth.users u ON u.id = p.id
  `;
  console.log("Profiles in public.profiles:", profiles);

  // Check if manish@gmail.com or dummy.mail.me@proton.me has a profile
  const targetUsers = await sql`
    SELECT id, email FROM auth.users WHERE email IN ('manish@gmail.com', 'dummy.mail.me@proton.me')
  `;
  console.log("Target users:", targetUsers);

  for (const u of targetUsers) {
    await sql`
      INSERT INTO public.profiles (id, display_name)
      VALUES (${u.id}, ${u.email.split('@')[0]})
      ON CONFLICT (id) DO NOTHING
    `;
    await sql`
      INSERT INTO public.user_roles (user_id, role, organization_id)
      VALUES (${u.id}, 'org_admin', '00000000-0000-0000-0000-000000000001')
      ON CONFLICT (user_id, organization_id, role) DO NOTHING
    `;
    // Update existing user_roles if they had employee with NULL organization_id
    await sql`
      UPDATE public.user_roles
      SET role = 'org_admin', organization_id = '00000000-0000-0000-0000-000000000001'
      WHERE user_id = ${u.id}
    `;
    // Also create or link an employee record for them if not already existing
    const existingEmp = await sql`SELECT id FROM public.employees WHERE user_id = ${u.id} OR email = ${u.email}`;
    if (existingEmp.length === 0) {
      await sql`
        INSERT INTO public.employees (organization_id, user_id, full_name, email, department, designation, employee_id)
        VALUES (
          '00000000-0000-0000-0000-000000000001',
          ${u.id},
          ${u.email.split('@')[0].toUpperCase()},
          ${u.email},
          'Executive Management',
          'Director / Org Admin',
          ${'EMP-' + u.id.slice(0, 4).toUpperCase()}
        )
      `;
    } else {
      await sql`
        UPDATE public.employees
        SET user_id = ${u.id}, organization_id = '00000000-0000-0000-0000-000000000001'
        WHERE id = ${existingEmp[0].id}
      `;
    }
  }

  console.log("Successfully assigned org_admin & employee profiles for logged-in accounts!");
  await sql.end();
}

run().catch(console.error);
