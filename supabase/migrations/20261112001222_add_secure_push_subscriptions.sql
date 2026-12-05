create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth_key text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  constraint push_subscriptions_endpoint_unique unique (endpoint),
  constraint push_subscriptions_endpoint_length check (char_length(endpoint) between 20 and 2048),
  constraint push_subscriptions_p256dh_length check (char_length(p256dh) between 20 and 256),
  constraint push_subscriptions_auth_length check (char_length(auth_key) between 8 and 128)
);
create index if not exists push_subscriptions_user_workspace_idx
  on public.push_subscriptions (user_id, workspace_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
drop policy if exists push_subscriptions_select_own on public.push_subscriptions;
create policy push_subscriptions_select_own on public.push_subscriptions
 for select to authenticated
 using (user_id = auth.uid() and exists (
   select 1 from public.profiles p
   where p.user_id = auth.uid() and p.workspace_id = push_subscriptions.workspace_id and p.active = true
 ));
drop policy if exists push_subscriptions_insert_own on public.push_subscriptions;
create policy push_subscriptions_insert_own on public.push_subscriptions
 for insert to authenticated
 with check (user_id = auth.uid() and exists (
   select 1 from public.profiles p
   where p.user_id = auth.uid() and p.workspace_id = push_subscriptions.workspace_id and p.active = true
 ));
drop policy if exists push_subscriptions_update_own on public.push_subscriptions;
create policy push_subscriptions_update_own on public.push_subscriptions
 for update to authenticated
 using (user_id = auth.uid() and exists (
   select 1 from public.profiles p
   where p.user_id = auth.uid() and p.workspace_id = push_subscriptions.workspace_id and p.active = true
 ))
 with check (user_id = auth.uid() and exists (
   select 1 from public.profiles p
   where p.user_id = auth.uid() and p.workspace_id = push_subscriptions.workspace_id and p.active = true
 ));
drop policy if exists push_subscriptions_delete_own on public.push_subscriptions;
create policy push_subscriptions_delete_own on public.push_subscriptions
 for delete to authenticated
 using (user_id = auth.uid() and exists (
   select 1 from public.profiles p
   where p.user_id = auth.uid() and p.workspace_id = push_subscriptions.workspace_id and p.active = true
 ));