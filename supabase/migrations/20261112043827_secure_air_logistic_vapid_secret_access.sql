
CREATE OR REPLACE FUNCTION public.air_get_vapid_config()
RETURNS TABLE(public_key text, private_key text, subject text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    max(ds.decrypted_secret) FILTER (WHERE ds.name = 'AIR_LOGISTIC_VAPID_PUBLIC_KEY') AS public_key,
    max(ds.decrypted_secret) FILTER (WHERE ds.name = 'AIR_LOGISTIC_VAPID_PRIVATE_KEY') AS private_key,
    COALESCE(
      max(ds.decrypted_secret) FILTER (WHERE ds.name = 'AIR_LOGISTIC_VAPID_SUBJECT'),
      'https://karimkago01-ship-it.github.io/Air-Logistic/'
    ) AS subject
  FROM vault.decrypted_secrets AS ds
  WHERE ds.name IN (
    'AIR_LOGISTIC_VAPID_PUBLIC_KEY',
    'AIR_LOGISTIC_VAPID_PRIVATE_KEY',
    'AIR_LOGISTIC_VAPID_SUBJECT'
  );
$$;

REVOKE ALL ON FUNCTION public.air_get_vapid_config() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.air_get_vapid_config() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.air_get_vapid_config() TO service_role;
