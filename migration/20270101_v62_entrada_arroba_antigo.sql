-- Quem trocou o @ continua entrando com o @ antigo enquanto ninguém mais o usar.
CREATE OR REPLACE FUNCTION public.v60_login_alias(p_username text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  WITH n AS (SELECT public.v60_clean_username(p_username) AS u), dono AS (
    SELECT p.id, 0 AS ordem, NULL::timestamptz AS quando FROM public.profiles p, n WHERE p.username = n.u
    UNION ALL
    SELECT h.user_id, 1, h.changed_at FROM public.username_history h, n WHERE h.username = n.u AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.username = n.u))
  SELECT pg_catalog.lower(u.email) FROM dono d JOIN looply_migration.verified_identity_links l ON l.legacy_user_id = d.id
    JOIN neon_auth."user" u ON u.id = l.neon_user_id
  WHERE u.email ILIKE '%@loooply.app' ORDER BY d.ordem, d.quando DESC NULLS LAST LIMIT 1;
$function$;
REVOKE ALL ON FUNCTION public.v60_login_alias(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_login_alias(text) TO anonymous, authenticated;
