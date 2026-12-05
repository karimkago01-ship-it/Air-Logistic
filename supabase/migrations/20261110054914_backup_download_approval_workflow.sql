create table public.backup_access_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  requester_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','rejected','consumed','expired')),
  requested_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  expires_at timestamptz,
  downloaded_at timestamptz
);
alter table public.backup_access_requests enable row level security;
revoke all on public.backup_access_requests from anon;
grant select, insert on public.backup_access_requests to authenticated;
grant update (status, reviewed_by, reviewed_at, expires_at, downloaded_at) on public.backup_access_requests to authenticated;
create policy "backup_requests_read_owner_or_requester"
on public.backup_access_requests for select to authenticated
using (
  workspace_id = (select private.my_workspace_id())
  and (requester_id = (select auth.uid()) or (select auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid)
);
create policy "backup_requests_insert_self"
on public.backup_access_requests for insert to authenticated
with check (
  requester_id = (select auth.uid())
  and requester_id <> '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
  and workspace_id = (select private.my_workspace_id())
  and status = 'pending'
);
create policy "backup_requests_owner_review"
on public.backup_access_requests for update to authenticated
using (
  (select auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
  and workspace_id = (select private.my_workspace_id())
  and status = 'pending'
)
with check (
  (select auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
  and workspace_id = (select private.my_workspace_id())
  and reviewed_by = (select auth.uid())
  and status in ('approved','rejected')
);
create policy "backup_requests_requester_consume"
on public.backup_access_requests for update to authenticated
using (
  requester_id = (select auth.uid())
  and status = 'approved'
  and expires_at > now()
)
with check (
  requester_id = (select auth.uid())
  and status = 'consumed'
  and downloaded_at is not null
);