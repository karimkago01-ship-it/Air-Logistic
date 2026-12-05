
create or replace function private.log_air_logistic_delivery_proof_activity()
returns trigger
language plpgsql
security definer
set search_path = 'pg_catalog', 'public'
as $function$
begin
  insert into public.activity_log (workspace_id, actor_id, action, details)
  values (
    new.workspace_id,
    new.recorded_by,
    'delivery_proof_created',
    jsonb_build_object(
      'delivery_proof_id', new.id,
      'shipment_id', new.shipment_id
    )
  );
  return new;
end;
$function$;

drop trigger if exists air_logistic_delivery_proof_audit on public.delivery_proofs;
create trigger air_logistic_delivery_proof_audit
after insert on public.delivery_proofs
for each row execute function private.log_air_logistic_delivery_proof_activity();
