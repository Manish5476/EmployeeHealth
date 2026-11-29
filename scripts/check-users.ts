import { loadStagingConfigOrAbort } from "./safety-guard";
import postgres from "postgres";

const cfg = loadStagingConfigOrAbort();
const sql = postgres(cfg.databaseUrl!);

async function run() {
  const targetUsers = await sql`
    SELECT id, email FROM auth.users WHERE email IN ('manish@gmail.com', 'dummy.mail.me@proton.me')
  `;
  console.log("Target users to elevate to admin:", targetUsers);

  for (const u of targetUsers) {
    // 1. Ensure profile exists in public.profiles
    await sql`
      INSERT INTO public.profiles (id, display_name)
      VALUES (${u.id}, ${u.email.split("@")[0]})
      ON CONFLICT (id) DO NOTHING
    `;

    // 2. Ensure role is 'admin' for Acme Staging Org 1
    await sql`
      DELETE FROM public.user_roles WHERE user_id = ${u.id}
    `;
    await sql`
      INSERT INTO public.user_roles (user_id, role, organization_id)
      VALUES (${u.id}, 'admin', '00000000-0000-0000-0000-000000000001')
    `;

    // 3. Ensure employee record exists for user
    const existingEmp =
      await sql`SELECT id FROM public.employees WHERE user_id = ${u.id} OR email = ${u.email}`;
    if (existingEmp.length === 0) {
      await sql`
        INSERT INTO public.employees (organization_id, user_id, full_name, email, department, designation, employee_id)
        VALUES (
          '00000000-0000-0000-0000-000000000001',
          ${u.id},
          ${u.email.split("@")[0].toUpperCase()},
          ${u.email},
          'Executive Management',
          'Director / Org Admin',
          ${"EMP-" + u.id.slice(0, 4).toUpperCase()}
        )
      `;
    } else {
      await sql`
        UPDATE public.employees
        SET user_id = ${u.id}, organization_id = '00000000-0000-0000-0000-000000000001'
        WHERE id = ${existingEmp[0].id}
      `;
    }

    // 4. Ensure consent and medical profile exist for the user
    await sql`
      INSERT INTO public.consents (user_id, organization_id, health_data_consent)
      VALUES (${u.id}, '00000000-0000-0000-0000-000000000001', true)
      ON CONFLICT (user_id) DO UPDATE SET health_data_consent = true, withdrawn_at = NULL
    `;
    await sql`
      INSERT INTO public.medical_profiles (owner_user_id, blood_group)
      VALUES (${u.id}, 'O+')
      ON CONFLICT DO NOTHING
    `;
  }

  const updatedRoles = await sql`
    SELECT ur.user_id, ur.role, ur.organization_id, u.email
    FROM public.user_roles ur
    JOIN auth.users u ON u.id = ur.user_id
    WHERE u.email IN ('manish@gmail.com', 'dummy.mail.me@proton.me')
  `;
  console.log("Updated Roles on Staging:", updatedRoles);

  await sql.end();
}

run().catch(console.error);
