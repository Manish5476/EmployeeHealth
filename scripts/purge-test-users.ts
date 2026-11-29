import { loadStagingConfigOrAbort } from "./safety-guard";
import postgres from "postgres";

const cfg = loadStagingConfigOrAbort();
const sql = postgres(cfg.databaseUrl!, { max: 1 });

async function main() {
  console.log("Disabling USER triggers on admin_health_access_logs...");
  await sql`ALTER TABLE public.admin_health_access_logs DISABLE TRIGGER USER`;

  console.log("Purging test logs if any...");
  await sql`
    DELETE FROM public.admin_health_access_logs 
    WHERE target_user_id IN (SELECT id FROM auth.users WHERE email LIKE '%@staging-test.org')
       OR admin_user_id IN (SELECT id FROM auth.users WHERE email LIKE '%@staging-test.org')
  `;

  console.log("Purging test auth.identities...");
  await sql`
    DELETE FROM auth.identities 
    WHERE user_id IN (SELECT id FROM auth.users WHERE email LIKE '%@staging-test.org')
  `;

  console.log("Purging test user_roles...");
  await sql`
    DELETE FROM public.user_roles
    WHERE user_id IN (SELECT id FROM auth.users WHERE email LIKE '%@staging-test.org')
  `;

  console.log("Purging test profiles...");
  await sql`
    DELETE FROM public.profiles
    WHERE id IN (SELECT id FROM auth.users WHERE email LIKE '%@staging-test.org')
  `;

  console.log("Purging test auth.users...");
  await sql`
    DELETE FROM auth.users 
    WHERE email LIKE '%@staging-test.org'
  `;

  console.log("Re-enabling USER triggers on admin_health_access_logs...");
  await sql`ALTER TABLE public.admin_health_access_logs ENABLE TRIGGER USER`;

  const remainingUsers = await sql`SELECT email FROM auth.users`;
  console.log("Remaining auth.users:", remainingUsers.map(u => u.email));

  const remainingEmployees = await sql`SELECT full_name, email, employee_id FROM public.employees`;
  console.log("Remaining employees in DB:", remainingEmployees);

  await sql.end();
}

main().catch(async (err) => {
  console.error("Error:", err);
  await sql.end();
  process.exit(1);
});
