
create index if not exists backup_access_requests_requester_id_idx
  on public.backup_access_requests (requester_id);

create index if not exists backup_access_requests_reviewed_by_idx
  on public.backup_access_requests (reviewed_by);

create index if not exists backup_access_requests_workspace_id_idx
  on public.backup_access_requests (workspace_id);

drop policy if exists backup_requests_owner_review on public.backup_access_requests;
drop policy if exists backup_requests_requester_consume on public.backup_access_requests;

create policy backup_requests_update_owner_or_requester
on public.backup_access_requests
for update
to authenticated
using (
  (
    (select auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
    and workspace_id = (select private.my_workspace_id())
    and status = 'pending'
  )
  or
  (
    requester_id = (select auth.uid())
    and status = 'approved'
    and expires_at > now()
  )
)
with check (
  (
    (select auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
    and workspace_id = (select private.my_workspace_id())
    and reviewed_by = (select auth.uid())
    and status = any (array['approved'::text, 'rejected'::text])
  )
  or
  (
    requester_id = (select auth.uid())
    and status = 'consumed'
    and downloaded_at is not null
  )
);
