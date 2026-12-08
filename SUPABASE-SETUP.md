# Supabase setup for the portal

## Current integration status

`supabase-config.js` contains the browser-safe project URL and publishable key. `supabase-setup.sql` creates the shared data tables, enables RLS, allows authenticated users to read, and allows only `jinyeongjin67@gmail.com` to write.

The portal application still needs its login and all data operations switched from localStorage to Supabase before multi-device sharing works. Existing browser-local records must be migrated once after that integration. Do not delete the original browser data until migration is verified.

## Database setup

The account `jinyeongjin67@gmail.com` must exist in Supabase Authentication > Users. Run the current `supabase-setup.sql` in the SQL Editor for the project whose URL is `https://amvbuxcxlojusgfrqsfu.supabase.co`.

Tables created:
- `portal_annual_sales`
- `portal_product_sales`
- `portal_organizations`

Policies require authentication to read and restrict writes to the designated admin email. Create separate Supabase Auth users for portal viewers. Never place a service_role/secret key in browser code or this repository.

## Security note

The existing legacy portal password is hard-coded in its page and is not suitable for protecting shared database writes. The completed application integration must use Supabase Auth sessions, with the RLS policies as the authoritative access control.
