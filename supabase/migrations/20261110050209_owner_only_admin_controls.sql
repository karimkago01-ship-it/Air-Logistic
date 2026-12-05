
-- Air Logistic owner-only protection for role, account and policy administration.
-- Owner is the existing Abu Rizq account; no application data rows are changed.
DROP POLICY IF EXISTS profile_admin_insert ON public.profiles;
CREATE POLICY profile_admin_insert ON public.profiles
FOR INSERT TO authenticated
WITH CHECK (
  (SELECT auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
  AND workspace_id = (SELECT private.my_workspace_id())
  AND role IN ('manager','employee','courier')
);

DROP POLICY IF EXISTS profile_admin_update ON public.profiles;
CREATE POLICY profile_admin_update ON public.profiles
FOR UPDATE TO authenticated
USING (
  (SELECT auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
  AND workspace_id = (SELECT private.my_workspace_id())
)
WITH CHECK (
  (SELECT auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
  AND workspace_id = (SELECT private.my_workspace_id())
  AND (
    (user_id = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid AND role = 'admin' AND active = true)
    OR
    (user_id <> '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid AND role IN ('manager','employee','courier'))
  )
);

DROP POLICY IF EXISTS records_read ON public.app_records;
CREATE POLICY records_read ON public.app_records
FOR SELECT TO authenticated
USING (
  workspace_id = (SELECT private.my_workspace_id())
  AND (
    collection NOT IN ('roles','policies')
    OR (SELECT auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
  )
  AND (
    (SELECT private.my_role()) IN ('admin','manager','employee')
    OR (
      (SELECT private.my_role()) = 'courier'
      AND collection = 'shipments'
      AND (data ->> 'courier_user_id') = (SELECT auth.uid())::text
    )
  )
);

DROP POLICY IF EXISTS records_insert ON public.app_records;
CREATE POLICY records_insert ON public.app_records
FOR INSERT TO authenticated
WITH CHECK (
  workspace_id = (SELECT private.my_workspace_id())
  AND (
    collection NOT IN ('roles','policies')
    OR (SELECT auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
  )
  AND (SELECT private.my_role()) IN ('admin','manager','employee')
);

DROP POLICY IF EXISTS records_update ON public.app_records;
CREATE POLICY records_update ON public.app_records
FOR UPDATE TO authenticated
USING (
  workspace_id = (SELECT private.my_workspace_id())
  AND (
    collection NOT IN ('roles','policies')
    OR (SELECT auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
  )
  AND (
    (SELECT private.my_role()) IN ('admin','manager','employee')
    OR (
      (SELECT private.my_role()) = 'courier'
      AND collection = 'shipments'
      AND (data ->> 'courier_user_id') = (SELECT auth.uid())::text
    )
  )
)
WITH CHECK (
  workspace_id = (SELECT private.my_workspace_id())
  AND (
    collection NOT IN ('roles','policies')
    OR (SELECT auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
  )
  AND (
    (SELECT private.my_role()) IN ('admin','manager','employee')
    OR (
      (SELECT private.my_role()) = 'courier'
      AND collection = 'shipments'
      AND (data ->> 'courier_user_id') = (SELECT auth.uid())::text
    )
  )
);

DROP POLICY IF EXISTS records_delete ON public.app_records;
CREATE POLICY records_delete ON public.app_records
FOR DELETE TO authenticated
USING (
  workspace_id = (SELECT private.my_workspace_id())
  AND (
    collection NOT IN ('roles','policies')
    OR (SELECT auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
  )
  AND (SELECT private.my_role()) IN ('admin','manager')
);

DROP POLICY IF EXISTS identity_access_requests_read ON public.identity_access_requests;
CREATE POLICY identity_access_requests_read ON public.identity_access_requests
FOR SELECT TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR (
    workspace_id = (SELECT private.my_workspace_id())
    AND (SELECT auth.uid()) = '0e7fe9b5-bc54-403b-9884-ad1facf5efe0'::uuid
  )
);
