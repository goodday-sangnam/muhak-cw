# Supabase setup for the portal

This repository now has the public browser connection settings in `supabase-config.js` and a database schema/policy script in `supabase-setup.sql`.

## Important status

These files prepare the Supabase project, but the portal's existing `index.html` still uses browser-local storage. The site will not sync between computers and phones until its application code is updated to use Supabase and Supabase Auth. Do not consider the integration complete yet.

## Configure the database securely

1. In Supabase, create an administrator account under **Authentication > Users**. Use an email/password that is not shared in this chat.
2. Open `supabase-setup.sql`. Replace all three occurrences of `ADMIN_EMAIL@example.com` with that exact admin email address.
3. Open **SQL Editor**, paste the updated SQL, and run it.
4. Create separate authenticated accounts for people who should be able to view the portal. The policies allow authenticated users to read; only the designated admin email can write.
5. Do not put a `service_role` or secret key in this repository or in browser code.

After the SQL has run, the application code still needs Supabase Auth login and database read/write integration before records will be shared. Existing localStorage data must also be imported once to seed the tables.
