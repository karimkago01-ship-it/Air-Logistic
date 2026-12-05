
revoke all privileges on table public.identity_documents from anon;
revoke all privileges on table public.identity_access_requests from anon;

revoke all privileges on table public.identity_documents from authenticated;
revoke all privileges on table public.identity_access_requests from authenticated;

grant select, insert, update on table public.identity_documents to authenticated;
grant select, insert, update on table public.identity_access_requests to authenticated;
