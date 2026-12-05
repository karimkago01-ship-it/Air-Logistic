grant delete on table public.notifications to authenticated;

drop policy if exists notifications_delete_own on public.notifications;
create policy notifications_delete_own
on public.notifications
for delete
to authenticated
using (
  workspace_id = (select private.my_workspace_id())
  and recipient_id = (select auth.uid())
);