create index if not exists app_diagnostics_user_id_idx on public.app_diagnostics (user_id);
create index if not exists app_diagnostics_workspace_id_idx on public.app_diagnostics (workspace_id);

drop policy if exists app_diagnostics_owner_read on public.app_diagnostics;
create policy app_diagnostics_owner_read
  on public.app_diagnostics for select to authenticated
  using (
    (select auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
    and user_id = (select auth.uid())
    and workspace_id = (select private.my_workspace_id())
  );

drop policy if exists app_diagnostics_owner_insert on public.app_diagnostics;
create policy app_diagnostics_owner_insert
  on public.app_diagnostics for insert to authenticated
  with check (
    (select auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
    and user_id = (select auth.uid())
    and workspace_id = (select private.my_workspace_id())
  );