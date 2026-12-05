
drop policy if exists air_delivery_proof_upload_own on storage.objects;
create policy air_delivery_proof_upload_own on storage.objects
for insert to authenticated
with check (
  bucket_id = 'air-logistic-delivery-proof'
  and (storage.foldername(name))[1] = ((select private.my_workspace_id())::text)
  and (storage.foldername(name))[2] = ((select auth.uid())::text)
  and exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid())
      and p.workspace_id = (select private.my_workspace_id())
      and p.active = true
  )
);
