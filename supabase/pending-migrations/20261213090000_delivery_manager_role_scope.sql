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

-- Resolve a delivery courier without granting employees broad profile-row access.
create or replace function public.air_resolve_delivery_courier(courier_full_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  matched_users uuid[];
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1
    from public.profiles actor
    where actor.user_id = (select auth.uid())
      and actor.workspace_id = (select private.my_workspace_id())
      and actor.active is true
      and actor.role in ('admin','manager','employee')
  ) then
    raise exception 'Active operational profile required';
  end if;

  if btrim(coalesce(courier_full_name, '')) = '' then
    raise exception 'Courier name is required';
  end if;

  select array_agg(p.user_id order by p.created_at, p.user_id)
    into matched_users
  from public.profiles p
  where p.workspace_id = (select private.my_workspace_id())
    and p.full_name = btrim(courier_full_name)
    and p.role = 'courier'
    and p.active is true;

  if coalesce(cardinality(matched_users), 0) <> 1 then
    raise exception 'Courier name must match exactly one active courier account';
  end if;

  return matched_users[1];
end;
$function$;

revoke all on function public.air_resolve_delivery_courier(text) from public, anon;
grant execute on function public.air_resolve_delivery_courier(text) to authenticated;

commit;
