import { loadStagingConfigOrAbort } from "./safety-guard";
import { createClient } from "@supabase/supabase-js";

async function run() {
  const cfg = loadStagingConfigOrAbort();
  if (!cfg.supabaseServiceRoleKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY required in .env.staging");
  }

  const supabase = createClient(cfg.supabaseUrl, cfg.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const superAdminEmail = "superadmin@employeehealth.com";
  const superAdminPassword = "SuperAdmin2026!#";

  console.log(`Setting up Super Admin account: ${superAdminEmail}`);

  // 1. Check if user already exists
  const { data: usersData, error: listError } = await supabase.auth.admin.listUsers();
  if (listError) throw listError;

  let superAdminUser = usersData.users.find((u) => u.email === superAdminEmail);

  if (superAdminUser) {
    console.log(`Updating existing superadmin user (${superAdminUser.id})...`);
    const { data: updated, error: updateErr } = await supabase.auth.admin.updateUserById(
      superAdminUser.id,
      {
        password: superAdminPassword,
        email_confirm: true,
      },
    );
    if (updateErr) throw updateErr;
    superAdminUser = updated.user;
  } else {
    console.log("Creating new superadmin user...");
    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email: superAdminEmail,
      password: superAdminPassword,
      email_confirm: true,
    });
    if (createErr) throw createErr;
    superAdminUser = created.user;
  }

  console.log(`Superadmin user id: ${superAdminUser.id}`);

  // 2. Ensure profile exists
  await supabase
    .from("profiles")
    .upsert({ id: superAdminUser.id, display_name: "Super Administrator" });

  // 3. Clear and set role using onConflict: "user_id, role"
  await supabase.from("user_roles").delete().eq("user_id", superAdminUser.id);
  const { error: insErr } = await supabase.from("user_roles").insert({
    user_id: superAdminUser.id,
    role: "super_admin",
    organization_id: "00000000-0000-0000-0000-000000000001",
  });
  if (insErr) {
    console.error("Error inserting super_admin role:", insErr);
  }

  // 4. Also ensure manish@gmail.com has super_admin role
  const manishUser = usersData.users.find((u) => u.email === "manish@gmail.com");
  if (manishUser) {
    console.log(`Also ensuring manish@gmail.com (${manishUser.id}) has super_admin role...`);
    await supabase.from("user_roles").delete().eq("user_id", manishUser.id);
    await supabase.from("user_roles").insert({
      user_id: manishUser.id,
      role: "super_admin",
      organization_id: "00000000-0000-0000-0000-000000000001",
    });
  }

  console.log("\n=========================================");
  console.log("SUPER ADMIN CREDENTIALS CONFIGURED:");
  console.log(`Email / User ID: ${superAdminEmail}`);
  console.log(`UUID:            ${superAdminUser.id}`);
  console.log(`Password:        ${superAdminPassword}`);
  if (manishUser) {
    console.log(`Also manish@gmail.com has been elevated to super_admin!`);
  }
  console.log("=========================================\n");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
