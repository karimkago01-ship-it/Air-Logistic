
create or replace function public.air_owner_bridge_authorized(p_token text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, vault
as $$
  select coalesce(
    p_token is not null
    and length(p_token) = 96
    and exists (
      select 1 from vault.decrypted_secrets
      where name = 'air_owner_integration_bridge'
        and decrypted_secret = p_token
    ),
    false
  );
$$;
revoke all on function public.air_owner_bridge_authorized(text) from public, anon, authenticated;
grant execute on function public.air_owner_bridge_authorized(text) to service_role;
