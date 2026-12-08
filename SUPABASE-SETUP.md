# Supabase portal setup and status

The project uses Supabase project `https://amvbuxcxlojusgfrqsfu.supabase.co` with a browser-safe publishable key in `supabase-config.js`. Do not add a service_role or secret key to the repository.

## Accounts and access

- Admin account: `jinyeongjin67@gmail.com`; only this account can write, as enforced by RLS.
- Shared read-only account: `muhak@gmail.com`; the same viewer password can be shared with authorized viewers.
- The site login is available at `shared-portal.html`. It offers separate viewer/admin modes and asks for a password only. Passwords must never be committed or shared in chat.

## Database

Run `supabase-setup.sql` in the SQL Editor for the project URL above. It creates `portal_annual_sales`, `portal_product_sales`, and `portal_organizations`, enables RLS, allows authenticated users to read, and grants write access only to the admin email. Running it again is safe.

## First data migration and ongoing sync

The shared portal bridge loads those three tables into the existing portal interface after Supabase login. On the first admin login, if an individual table is empty, its records in that browser's localStorage are copied to Supabase. This is a one-time bootstrap; do not clear old browser data until checking both devices. Thereafter admin changes to those collections are synced to Supabase and authenticated viewer sessions read the shared tables.

For the first migration, sign in as the admin from the computer/browser that currently contains the original data. Once the records appear, open the same shared-portal page on the phone and sign in with the viewer account to verify. If there are multiple data-containing browsers, the initial migration copies from only the admin browser; do not use the file-transfer/import feature on an already seeded database without checking for duplicates.

## Limitations

The legacy `index.html` remains the underlying UI and should be opened through `shared-portal.html` for shared access. Its old local login is not the security boundary for Supabase; RLS is. Treat the shared viewer password as a credential for everyone who knows it, and rotate it in Supabase if it is disclosed.
