-- Run in Supabase SQL Editor for existing deployments.
-- These policies only permit the shared viewer to modify branch schedule rows.
drop policy if exists "viewer inserts branch schedules" on public.portal_performance;
create policy "viewer inserts branch schedules" on public.portal_performance
  for insert to authenticated
  with check ((auth.jwt() ->> 'email') = 'muhak@gmail.com'
    and data ->> 'recordType' = 'branchSchedule' and id like 'branch-schedule:%'
    and data ->> 'id' = id);

drop policy if exists "viewer updates branch schedules" on public.portal_performance;
create policy "viewer updates branch schedules" on public.portal_performance
  for update to authenticated
  using ((auth.jwt() ->> 'email') = 'muhak@gmail.com'
    and data ->> 'recordType' = 'branchSchedule' and id like 'branch-schedule:%')
  with check ((auth.jwt() ->> 'email') = 'muhak@gmail.com'
    and data ->> 'recordType' = 'branchSchedule' and id like 'branch-schedule:%'
    and data ->> 'id' = id);

drop policy if exists "viewer deletes branch schedules" on public.portal_performance;
create policy "viewer deletes branch schedules" on public.portal_performance
  for delete to authenticated
  using ((auth.jwt() ->> 'email') = 'muhak@gmail.com'
    and data ->> 'recordType' = 'branchSchedule' and id like 'branch-schedule:%');
