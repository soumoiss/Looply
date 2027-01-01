-- medidas do som e do atraso de cada chamada (só números, nada do que foi dito) e o nome do Uno
ALTER TABLE public.looply_uso_chamadas ADD COLUMN IF NOT EXISTS som jsonb;
CREATE OR REPLACE FUNCTION public.v69_chamada(p_conv uuid, p_call uuid, p_modo text, p_seg integer, p_ponte bigint DEFAULT 0, p_som jsonb DEFAULT NULL) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE ok boolean := public.v67_chamada(p_conv, p_call, p_modo, p_seg, p_ponte);
BEGIN
  IF ok AND pg_catalog.jsonb_typeof(p_som) = 'object' AND pg_catalog.octet_length(p_som::text) < 600 THEN
    UPDATE public.looply_uso_chamadas SET som = p_som WHERE call_id = p_call AND user_id = public.looply_legacy_uid();
  END IF;
  RETURN ok;
END $$;
REVOKE ALL ON FUNCTION public.v69_chamada(uuid, uuid, text, integer, bigint, jsonb) FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.v69_chamada(uuid, uuid, text, integer, bigint, jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.v65_nome(p_tipo text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO '' AS $function$ SELECT coalesce(('{"damas":"Damas","xadrez":"Xadrez","ligue4":"Ligue 4","batalha":"Batalha naval","pontinhos":"Pontinhos","memoria":"Memória","domino":"Dominó","cores":"Uno","stop":"Stop"}'::jsonb)->>p_tipo, 'jogo') $function$;
NOTIFY pgrst, 'reload schema';
