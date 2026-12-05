
alter table public.delivery_proofs
  add constraint delivery_proofs_private_paths_check
  check (
    proof_image_path like workspace_id::text || '/' || recorded_by::text || '/%'
    and (signature_path is null or signature_path like workspace_id::text || '/' || recorded_by::text || '/%')
  ) not valid;
alter table public.delivery_proofs validate constraint delivery_proofs_private_paths_check;

alter table public.delivery_proofs
  add constraint delivery_proofs_gps_pair_check
  check (
    (latitude is null and longitude is null)
    or (latitude is not null and longitude is not null)
  ) not valid;
alter table public.delivery_proofs validate constraint delivery_proofs_gps_pair_check;
