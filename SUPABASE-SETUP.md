# Supabase portal setup and status

The project uses Supabase project `https://amvbuxcxlojusgfrqsfu.supabase.co` with a browser-safe publishable key in `supabase-config.js`. Do not add a service_role or secret key to the repository.

## Accounts and access

- Admin account: `jinyeongjin67@gmail.com`; can manage all records.
- Shared viewer account: `muhak@gmail.com`; can create and edit secondary dealers and organizations, and create, edit and delete branch schedules. Other categories remain restricted.
- Open `shared-portal.html` for the Supabase-backed sign-in page. Do not use the legacy standalone `index.html` when you need shared/cloud data.

## Change a password

After signing in through `shared-portal.html`, choose **비밀번호 변경** in the top bar. Enter the current password, then the new password twice (minimum 8 characters). The app verifies the current password with Supabase Auth and updates that same account. No password is stored in this repository. Changing the shared viewer account password affects every viewer using `muhak@gmail.com`; tell authorized viewers the new password securely.

## Automatic cloud saving

The portal reads annual sales, product sales, and organization records from Supabase after login. Any successful add/edit/delete action by the admin on any computer or mobile device is automatically synchronized to the corresponding Supabase table. The other devices see the shared data after they sign in or reload the portal. A cloud-save status appears in the portal header; if a save fails, an error is shown. Do not assume a failed save succeeded.

Only records created or changed after using `shared-portal.html` are automatically synchronized. The first admin login on a browser with existing local-only records can seed an empty Supabase table from that browser. If the cloud table already contains records, it is treated as authoritative and copied into the browser; it will not merge a second browser's local data. Before relying on the portal, verify any older records from other browsers separately and do not clear local browser data until migration is verified.

## Excel reports

Administrators can select the report date and preview, edit, and save `.xlsx` files in 매출 관리 and 1차 거래처 관리. 종합 현황 displays both monthly report views for administrators and viewers, listing every saved report for the selected month by report date; cumulative snapshots are not added together. The supported formats are the supplied 창원지점 report workbooks: the `카톡보고` sheet for sales and the `창원` sheet for dealers. Files are processed in the browser; only the confirmed report is stored in the existing Supabase tables. Re-uploading replaces the report for the same date, without deleting manually entered records. Enter the actual report date carefully: the sales sheet does not contain a complete date. Excel formulas must have saved, error-free results. Subtotals and details are independent source values, so check both when editing the preview.

For 상권 음용비, first select the roster month in 실적관리. An administrator can preview the workbook's `일별 DB` sheet; rows are limited to that month's registered promotion goals or performance names plus 진영진, including for historical workbook months. Invalid dates and mismatched totals are reported and excluded. Confirming an import replaces only the imported workbook documents for the months present; manual entries are retained and included in the totals, so avoid entering the same data twice. Missing numeric cells are treated as zero, as in the workbook's SUM formula. Monthly 무학 음용비 is the sum of 무학 table counts divided by the sum of all product table counts; month comparison shows both percentage-point difference and relative percentage change. Viewer accounts can read but cannot edit this category.

## Database

Run `supabase-setup.sql` in the SQL Editor for the project URL above. It creates the portal tables and configures RLS. **Existing deployments must run it again** to enable viewer creation and editing of secondary dealers and organizations; until then Supabase rejects those writes. Running it again is safe.

For an existing deployment, run `supabase-schedule-setup.sql` in the Supabase SQL Editor to enable viewer creation, editing and deletion of branch schedules. Deploying the website alone does not apply database policies; until this SQL is run, viewer schedule writes will fail. The policy does not grant viewer write access to other performance records. The full `supabase-setup.sql` includes the same policies for new installations.

For 상권 음용비, run `supabase-market-drinking-setup.sql` in the Supabase SQL Editor. It creates a separate table readable by signed-in users and writable only by the admin. The website deployment does not execute this SQL. The full setup script also contains these settings.

Create both users under Supabase Authentication > Users. Do not put either password in chat, source code, or repository files. Rotate the shared viewer password in Supabase if it is disclosed.

## Access control and limitations

The existing `index.html` is the underlying legacy UI. It is loaded by the shared portal after Supabase login. Database RLS is the security boundary, not the role labels or buttons in the UI. Do not expose a service_role or secret key in browser code.
