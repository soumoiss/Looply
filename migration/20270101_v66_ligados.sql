-- v66: Spotify e Pinterest de cada pessoa (só o endereço público que ela mesma colou; nenhuma senha, nenhum acesso à conta).
CREATE TABLE IF NOT EXISTS public.looply_ligados (user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, servico text NOT NULL CHECK (servico IN ('spotify','pinterest')), dados jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, servico));
ALTER TABLE public.looply_ligados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.looply_ligados FROM PUBLIC, anonymous, authenticated;
CREATE OR REPLACE FUNCTION public.v66_ligados(p_servico text DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('u', l.user_id, 's', l.servico, 'd', l.dados) ORDER BY (l.user_id = public.looply_legacy_uid()) DESC, l.updated_at DESC), '[]') FROM public.looply_ligados l
   WHERE public.looply_legacy_uid() IS NOT NULL AND (p_servico IS NULL OR l.servico = p_servico) $function$;
CREATE OR REPLACE FUNCTION public.v66_liga(p_servico text, p_dados jsonb) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid();
BEGIN
  IF eu IS NULL THEN RAISE EXCEPTION 'login_required' USING ERRCODE = '42501'; END IF; IF p_servico NOT IN ('spotify', 'pinterest') THEN RAISE EXCEPTION 'invalid' USING ERRCODE = '22023'; END IF;
  IF p_dados IS NULL OR p_dados = 'null'::jsonb THEN DELETE FROM public.looply_ligados WHERE user_id = eu AND servico = p_servico; RETURN true; END IF;
  IF pg_catalog.jsonb_typeof(p_dados) <> 'object' OR pg_catalog.length(p_dados::text) > 12000 THEN RAISE EXCEPTION 'invalid' USING ERRCODE = '22023'; END IF;
  INSERT INTO public.looply_ligados (user_id, servico, dados) VALUES (eu, p_servico, p_dados) ON CONFLICT (user_id, servico) DO UPDATE SET dados = excluded.dados, updated_at = pg_catalog.now(); RETURN true;
END $function$;
REVOKE ALL ON FUNCTION public.v66_ligados(text) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.v66_ligados(text) TO authenticated;
REVOKE ALL ON FUNCTION public.v66_liga(text,jsonb) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.v66_liga(text,jsonb) TO authenticated;
