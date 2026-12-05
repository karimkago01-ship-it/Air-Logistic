
-- Additive-only Air Logistic hardening: preserve existing records and policies.
create table if not exists public.delivery_proofs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  shipment_id text not null check (char_length(shipment_id) between 1 and 120),
  recorded_by uuid not null references auth.users(id) on delete restrict,
  recipient_name text not null check (char_length(recipient_name) between 1 and 160),
  proof_image_path text not null,
  signature_path text,
  delivered_at timestamptz not null default now(),
  latitude double precision,
  longitude double precision,
  location_accuracy_m double precision,
  notes text not null default '' check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  constraint delivery_proofs_latitude_range check (latitude is null or latitude between -90 and 90),
  constraint delivery_proofs_longitude_range check (longitude is null or longitude between -180 and 180),
  constraint delivery_proofs_accuracy_positive check (location_accuracy_m is null or location_accuracy_m >= 0)
);
create index if not exists delivery_proofs_workspace_shipment_created_idx
  on public.delivery_proofs (workspace_id, shipment_id, created_at desc);
create index if not exists delivery_proofs_workspace_recorded_created_idx
  on public.delivery_proofs (workspace_id, recorded_by, created_at desc);

alter table public.delivery_proofs enable row level security;
revoke all on public.delivery_proofs from anon;
grant select, insert on public.delivery_proofs to authenticated;
revoke update, delete, truncate, references, trigger on public.delivery_proofs from authenticated;

do $policy$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='delivery_proofs' and policyname='delivery_proofs_read_workspace') then
    create policy delivery_proofs_read_workspace on public.delivery_proofs
      for select to authenticated
      using (
        workspace_id = (select private.my_workspace_id())
        and (
          recorded_by = (select auth.uid())
          or (select private.my_role()) in ('admin','manager')
        )
      );
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='delivery_proofs' and policyname='delivery_proofs_insert_own') then
    create policy delivery_proofs_insert_own on public.delivery_proofs
      for insert to authenticated
      with check (
        workspace_id = (select private.my_workspace_id())
        and recorded_by = (select auth.uid())
        and exists (
          select 1 from public.profiles p
          where p.user_id = (select auth.uid())
            and p.workspace_id = delivery_proofs.workspace_id
            and p.active = true
        )
      );
  end if;
end
$policy$;

create table if not exists public.app_runtime_diagnostics (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  event_type text not null check (char_length(event_type) between 1 and 80),
  message text not null check (char_length(message) between 1 and 700),
  page text not null default '' check (char_length(page) <= 120),
  route text not null default '' check (char_length(route) <= 180),
  app_version text not null default '' check (char_length(app_version) <= 80),
  created_at timestamptz not null default now()
);
create index if not exists app_runtime_diag_workspace_created_idx
  on public.app_runtime_diagnostics (workspace_id, created_at desc);
create index if not exists app_runtime_diag_user_created_idx
  on public.app_runtime_diagnostics (user_id, created_at desc);

alter table public.app_runtime_diagnostics enable row level security;
revoke all on public.app_runtime_diagnostics from anon;
grant select, insert on public.app_runtime_diagnostics to authenticated;
revoke update, delete, truncate, references, trigger on public.app_runtime_diagnostics from authenticated;

do $policy$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='app_runtime_diagnostics' and policyname='runtime_diag_insert_own') then
    create policy runtime_diag_insert_own on public.app_runtime_diagnostics
      for insert to authenticated
      with check (
        user_id = (select auth.uid())
        and workspace_id = (select private.my_workspace_id())
        and exists (
          select 1 from public.profiles p
          where p.user_id = (select auth.uid())
            and p.workspace_id = app_runtime_diagnostics.workspace_id
            and p.active = true
        )
      );
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='app_runtime_diagnostics' and policyname='runtime_diag_owner_read') then
    create policy runtime_diag_owner_read on public.app_runtime_diagnostics
      for select to authenticated
      using (
        workspace_id = (select private.my_workspace_id())
        and (select auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
        and (select private.my_role()) = 'admin'
      );
  end if;
end
$policy$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'air-logistic-delivery-proof',
  'air-logistic-delivery-proof',
  false,
  15728640,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do nothing;

do $storage_policy$
begin
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='air_delivery_proof_upload_own') then
    create policy air_delivery_proof_upload_own on storage.objects
      for insert to authenticated
      with check (
        bucket_id = 'air-logistic-delivery-proof'
        and (storage.foldername(name))[1] = ((select private.my_workspace_id())::text)
        and (storage.foldername(name))[2] = ((select auth.uid())::text)
      );
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='air_delivery_proof_read_scoped') then
    create policy air_delivery_proof_read_scoped on storage.objects
      for select to authenticated
      using (
        bucket_id = 'air-logistic-delivery-proof'
        and (storage.foldername(name))[1] = ((select private.my_workspace_id())::text)
        and (
          (storage.foldername(name))[2] = ((select auth.uid())::text)
          or (select private.my_role()) in ('admin','manager')
        )
      );
  end if;
end
$storage_policy$;
