/**
 * Create an admin account. Fails if the email is already registered.
 * Run: ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run admin:create
 */
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config();

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

async function main() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD');
  if (ADMIN_PASSWORD.length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters');

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const email = ADMIN_EMAIL.trim().toLowerCase();

  const { data, error } = await supabase.auth.admin.createUser({ email, password: ADMIN_PASSWORD, email_confirm: true });
  if (error) throw new Error(error.message);

  const { error: insertError } = await supabase
    .from('users')
    .insert({ id: data.user.id, email, role: 'ADMIN', email_verified: true, status: 'active' });

  if (insertError) {
    await supabase.auth.admin.deleteUser(data.user.id);
    throw new Error(insertError.message);
  }

  console.log(`Admin created: ${email}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
