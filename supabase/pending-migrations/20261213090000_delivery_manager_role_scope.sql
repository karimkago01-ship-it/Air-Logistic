-- Air Logistic: delivery-manager role scope.
-- Staged under pending-migrations until role-scoped cache and staging tests pass.
-- No rows are modified or deleted by this migration.

begin;

drop policy if exists records_read on public.app_records;
create policy records_read on public.app_records
for select to authenticated
using (
  workspace_id = (select private.my_workspace_id())
  and (
    (
      (select private.my_role()) in ('admin','manager')
      and (
        collection not in ('roles','policies')
        or (select auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
      )
    )
    or (
      (select private.my_role()) = 'employee'
      and collection in ('shipments','customers','drivers','transfers')
    )
    or (
      (select private.my_role()) = 'courier'
      and collection = 'shipments'
      and data ->> 'courier_user_id' = (select auth.uid())::text
    )
  )
);

drop policy if exists records_insert on public.app_records;
create policy records_insert on public.app_records
for insert to authenticated
with check (
  workspace_id = (select private.my_workspace_id())
  and (
    (
      (select private.my_role()) in ('admin','manager')
      and (
        collection not in ('roles','policies')
        or (select auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
      )
    )
    or (
      (select private.my_role()) = 'employee'
      and collection in ('shipments','customers','drivers','transfers')
    )
  )
);

drop policy if exists records_update on public.app_records;
create policy records_update on public.app_records
for update to authenticated
using (
  workspace_id = (select private.my_workspace_id())
  and (
    (
      (select private.my_role()) in ('admin','manager')
      and (
        collection not in ('roles','policies')
        or (select auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
      )
    )
    or (
      (select private.my_role()) = 'employee'
      and collection in ('shipments','customers','drivers','transfers')
    )
    or (
      (select private.my_role()) = 'courier'
      and collection = 'shipments'
      and data ->> 'courier_user_id' = (select auth.uid())::text
    )
  )
)
with check (
  workspace_id = (select private.my_workspace_id())
  and (
    (
      (select private.my_role()) in ('admin','manager')
      and (
        collection not in ('roles','policies')
        or (select auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
      )
    )
    or (
      (select private.my_role()) = 'employee'
      and collection in ('shipments','customers','drivers','transfers')
    )
    or (
      (select private.my_role()) = 'courier'
      and collection = 'shipments'
      and data ->> 'courier_user_id' = (select auth.uid())::text
    )
  )
);

-- Delete remains restricted to admin/manager as in the current production policy.
commit;
