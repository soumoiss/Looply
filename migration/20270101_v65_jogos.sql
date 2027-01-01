-- v65: partidas de qualquer jogo, em dupla ou em grupo. Quem não é da conversa não vê; cartas e peças dos outros nunca saem do servidor.
CREATE TABLE IF NOT EXISTS public.looply_partidas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo ~ '^[a-z0-9]{3,16}$'), criador uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, jogadores uuid[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta','ativa','fim','cancelada')), opcoes jsonb NOT NULL DEFAULT '{}', estado jsonb NOT NULL DEFAULT '{}', segredo jsonb NOT NULL DEFAULT '{}',
  vez uuid, ultimo uuid, versao integer NOT NULL DEFAULT 0, vencedor uuid, placar jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS looply_partidas_sala ON public.looply_partidas (conversation_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS looply_partidas_vez ON public.looply_partidas (updated_at) WHERE status IN ('aberta','ativa');
ALTER TABLE public.looply_partidas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.looply_partidas FROM PUBLIC, anonymous, authenticated;

-- limites de cada jogo: mínimo e máximo de pessoas
CREATE OR REPLACE FUNCTION public.v65_gente(p_tipo text) RETURNS integer[] LANGUAGE sql IMMUTABLE SET search_path TO '' AS $function$
  SELECT CASE p_tipo WHEN 'damas' THEN ARRAY[2,2] WHEN 'xadrez' THEN ARRAY[2,2] WHEN 'ligue4' THEN ARRAY[2,2] WHEN 'batalha' THEN ARRAY[2,2] WHEN 'pontinhos' THEN ARRAY[2,4] WHEN 'memoria' THEN ARRAY[2,4] WHEN 'domino' THEN ARRAY[2,4] WHEN 'cores' THEN ARRAY[2,8] WHEN 'stop' THEN ARRAY[2,12] END $function$;

-- embaralhar com sorte de verdade
CREATE OR REPLACE FUNCTION public.v65_mistura(p jsonb) RETURNS jsonb LANGUAGE sql VOLATILE SET search_path TO '' AS $function$ SELECT coalesce(pg_catalog.jsonb_agg(x ORDER BY gen_random_uuid()), '[]') FROM pg_catalog.jsonb_array_elements(p) x $function$;

-- o que cada pessoa pode ver da partida
CREATE OR REPLACE FUNCTION public.v65_visto(g public.looply_partidas, eu uuid) RETURNS jsonb LANGUAGE sql STABLE SET search_path TO '' AS $function$
  SELECT pg_catalog.jsonb_build_object('id', g.id, 'c', g.conversation_id, 'tipo', g.tipo, 'criador', g.criador, 'jogadores', g.jogadores, 'status', g.status, 'opcoes', g.opcoes, 'estado', g.estado, 'vez', g.vez, 'ultimo', g.ultimo, 'versao', g.versao, 'vencedor', g.vencedor, 'placar', g.placar, 'em', g.updated_at, 'agora', pg_catalog.clock_timestamp(),
    'minha', CASE WHEN g.segredo ? 'maos' THEN g.segredo->'maos'->(eu::text) WHEN g.segredo ? 'frotas' THEN g.segredo->'frotas'->(eu::text) WHEN g.segredo ? 'folhas' THEN g.segredo->'folhas'->(eu::text) END,
    'conta', CASE WHEN g.segredo ? 'maos' THEN (SELECT pg_catalog.jsonb_object_agg(k, pg_catalog.jsonb_array_length(v)) FROM pg_catalog.jsonb_each(g.segredo->'maos') e(k, v)) END,
    'monte', CASE WHEN g.segredo ? 'monte' THEN pg_catalog.jsonb_array_length(g.segredo->'monte') END,
    'prontos', CASE WHEN g.segredo ? 'frotas' THEN (SELECT coalesce(pg_catalog.jsonb_agg(k), '[]') FROM pg_catalog.jsonb_object_keys(g.segredo->'frotas') k) END,
    'maos', CASE WHEN g.status = 'fim' AND g.segredo ? 'maos' THEN g.segredo->'maos' END, 'frotas', CASE WHEN g.status = 'fim' AND g.segredo ? 'frotas' THEN g.segredo->'frotas' END) $function$;

CREATE OR REPLACE FUNCTION public.v65_jogo_ver(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE g public.looply_partidas; eu uuid := public.looply_legacy_uid();
BEGIN SELECT * INTO g FROM public.looply_partidas WHERE id = p_id; IF g.id IS NULL OR eu IS NULL OR NOT public.v3_is_conversation_member(g.conversation_id) THEN RAISE EXCEPTION 'game_unavailable' USING ERRCODE = '42501'; END IF; RETURN public.v65_visto(g, eu); END $function$;

-- as partidas desta conversa (ou de todas as minhas), a mais nova de cada jogo
CREATE OR REPLACE FUNCTION public.v65_jogos(p_conversation_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', x.id, 'c', x.conversation_id, 'tipo', x.tipo, 'jogadores', x.jogadores, 'status', x.status, 'vez', x.vez, 'criador', x.criador, 'vencedor', x.vencedor, 'em', x.updated_at) ORDER BY x.updated_at DESC), '[]') FROM (
    SELECT DISTINCT ON (p.conversation_id, p.tipo) p.* FROM public.looply_partidas p JOIN public.conversation_participants m ON m.conversation_id = p.conversation_id AND m.user_id = public.looply_legacy_uid()
    WHERE (p_conversation_id IS NULL OR p.conversation_id = p_conversation_id) AND p.status <> 'cancelada' AND p.updated_at > pg_catalog.now() - interval '20 days' ORDER BY p.conversation_id, p.tipo, p.updated_at DESC) x $function$;

-- distribui e define quem começa
CREATE OR REPLACE FUNCTION public.v65_inicia(g public.looply_partidas) RETURNS public.looply_partidas LANGUAGE plpgsql VOLATILE SET search_path TO '' AS $function$
DECLARE b jsonb; m jsonb := '{}'; u uuid; k integer; i integer; maior integer := -1; d jsonb; n integer := pg_catalog.cardinality(g.jogadores);
BEGIN
  g.status := 'ativa'; g.vencedor := NULL; g.estado := '{}'; g.segredo := '{}'; g.ultimo := NULL;
  -- a cada partida, começa a pessoa seguinte
  i := coalesce((g.opcoes->>'rodada')::integer, 0); g.vez := g.jogadores[1 + i % n]; g.opcoes := g.opcoes || pg_catalog.jsonb_build_object('rodada', i + 1);
  IF g.tipo = 'cores' THEN
    SELECT public.v65_mistura(pg_catalog.jsonb_agg(c)) INTO b FROM (SELECT cor || v AS c FROM pg_catalog.unnest(ARRAY['a','b','c','d']) cor, pg_catalog.unnest(ARRAY['0','1','2','3','4','5','6','7','8','9','1','2','3','4','5','6','7','8','9','p','p','v','v','m','m']) v UNION ALL SELECT x FROM pg_catalog.unnest(ARRAY['xc','xc','xc','xc','xq','xq','xq','xq']) x) z;
    FOREACH u IN ARRAY g.jogadores LOOP m := m || pg_catalog.jsonb_build_object(u::text, (SELECT pg_catalog.jsonb_agg(x) FROM pg_catalog.jsonb_array_elements(b) WITH ORDINALITY t(x, o) WHERE o <= 7)); b := (SELECT pg_catalog.jsonb_agg(x ORDER BY o) FROM pg_catalog.jsonb_array_elements(b) WITH ORDINALITY t(x, o) WHERE o > 7); END LOOP;
    SELECT o::integer INTO k FROM pg_catalog.jsonb_array_elements_text(b) WITH ORDINALITY t(x, o) WHERE x ~ '^[abcd][0-9]$' ORDER BY o LIMIT 1;
    g.estado := pg_catalog.jsonb_build_object('mesa', b->>(k - 1), 'cor', pg_catalog.left(b->>(k - 1), 1), 'sentido', 1, 'comprou', false, 'log', '[]'::jsonb); g.segredo := pg_catalog.jsonb_build_object('monte', b - (k - 1), 'maos', m, 'descarte', '[]'::jsonb);
  ELSIF g.tipo = 'domino' THEN
    SELECT public.v65_mistura(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(x, y))) INTO b FROM pg_catalog.generate_series(0, 6) x, pg_catalog.generate_series(0, 6) y WHERE x <= y;
    FOREACH u IN ARRAY g.jogadores LOOP d := (SELECT pg_catalog.jsonb_agg(x) FROM pg_catalog.jsonb_array_elements(b) WITH ORDINALITY t(x, o) WHERE o <= 7); m := m || pg_catalog.jsonb_build_object(u::text, d); b := coalesce((SELECT pg_catalog.jsonb_agg(x ORDER BY o) FROM pg_catalog.jsonb_array_elements(b) WITH ORDINALITY t(x, o) WHERE o > 7), '[]');
      -- sai quem tem a maior dupla
      SELECT max((x->>0)::integer) INTO k FROM pg_catalog.jsonb_array_elements(d) x WHERE x->>0 = x->>1; IF coalesce(k, -1) > maior THEN maior := k; g.vez := u; END IF; END LOOP;
    g.estado := pg_catalog.jsonb_build_object('mesa', '[]'::jsonb, 'pontas', NULL, 'passes', 0, 'saida', CASE WHEN maior >= 0 THEN maior END); g.segredo := pg_catalog.jsonb_build_object('monte', b, 'maos', m);
  ELSIF g.tipo = 'batalha' THEN g.estado := pg_catalog.jsonb_build_object('fase', 'frota', 'tiros', '{}'::jsonb, 'afundados', '{}'::jsonb); g.segredo := '{"frotas":{}}';
  ELSIF g.tipo = 'stop' THEN g.estado := pg_catalog.jsonb_build_object('fase', 'espera', 'rodada', 0, 'usadas', '', 'pontos', '{}'::jsonb); g.segredo := '{"folhas":{}}'; g.vez := NULL;
  ELSIF g.tipo = 'memoria' THEN g.estado := pg_catalog.jsonb_build_object('cartas', (SELECT pg_catalog.jsonb_agg(x ORDER BY gen_random_uuid()) FROM (SELECT x FROM (SELECT x FROM pg_catalog.generate_series(0, 27) x ORDER BY gen_random_uuid() LIMIT 12) s, pg_catalog.generate_series(1, 2)) z), 'achadas', '{}'::jsonb, 'abertas', '[]'::jsonb);
  END IF; RETURN g;
END $function$;

CREATE OR REPLACE FUNCTION public.v65_jogo_cria(p_conversation_id uuid, p_tipo text, p_opcoes jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); g public.looply_partidas; l integer[] := public.v65_gente(p_tipo); t text; o uuid;
BEGIN
  IF eu IS NULL OR NOT public.v3_is_conversation_member(p_conversation_id) THEN RAISE EXCEPTION 'conversation_membership_required' USING ERRCODE = '42501'; END IF;
  IF NOT public.v47_feature_enabled('games') THEN RAISE EXCEPTION 'looply_feature_disabled:games' USING ERRCODE = '42501'; END IF;
  IF l IS NULL THEN RAISE EXCEPTION 'game_unknown' USING ERRCODE = '22023'; END IF;
  IF (SELECT count(*) FROM public.looply_partidas WHERE criador = eu AND created_at > pg_catalog.now() - interval '1 minute') >= 8 THEN RAISE EXCEPTION 'too_many' USING ERRCODE = '22023'; END IF;
  SELECT kind INTO t FROM public.conversations WHERE id = p_conversation_id;
  SELECT * INTO g FROM public.looply_partidas WHERE conversation_id = p_conversation_id AND tipo = p_tipo AND status IN ('aberta', 'ativa') ORDER BY updated_at DESC LIMIT 1;
  IF g.id IS NOT NULL AND (t = 'direct' OR g.status = 'aberta' OR g.updated_at > pg_catalog.now() - interval '30 minutes') THEN RETURN public.v65_visto(g, eu); END IF;
  IF g.id IS NOT NULL THEN UPDATE public.looply_partidas SET status = 'cancelada' WHERE id = g.id; END IF;
  INSERT INTO public.looply_partidas (conversation_id, tipo, criador, jogadores, opcoes) VALUES (p_conversation_id, p_tipo, eu, ARRAY[eu], CASE WHEN pg_catalog.jsonb_typeof(p_opcoes) = 'object' AND pg_catalog.length(p_opcoes::text) < 2000 THEN p_opcoes - 'rodada' ELSE '{}' END) RETURNING * INTO g;
  IF t = 'direct' THEN SELECT user_id INTO o FROM public.conversation_participants WHERE conversation_id = p_conversation_id AND user_id <> eu LIMIT 1; g.jogadores := ARRAY[eu, o]; g := public.v65_inicia(g); g.ultimo := eu;
    UPDATE public.looply_partidas SET jogadores = g.jogadores, status = g.status, estado = g.estado, segredo = g.segredo, vez = g.vez, ultimo = eu, opcoes = g.opcoes WHERE id = g.id; END IF;
  RETURN public.v65_visto(g, eu);
END $function$;

-- entrar, sair, começar, de novo e encerrar
CREATE OR REPLACE FUNCTION public.v65_jogo_mesa(p_id uuid, p_acao text, p_opcoes jsonb DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); g public.looply_partidas; l integer[]; r uuid[];
BEGIN
  SELECT * INTO g FROM public.looply_partidas WHERE id = p_id FOR UPDATE; IF g.id IS NULL OR eu IS NULL OR NOT public.v3_is_conversation_member(g.conversation_id) THEN RAISE EXCEPTION 'game_unavailable' USING ERRCODE = '42501'; END IF; l := public.v65_gente(g.tipo);
  IF p_acao = 'entra' THEN IF g.status <> 'aberta' OR eu = ANY (g.jogadores) THEN RETURN public.v65_visto(g, eu); END IF; IF pg_catalog.cardinality(g.jogadores) >= l[2] THEN RAISE EXCEPTION 'game_full' USING ERRCODE = '22023'; END IF; g.jogadores := g.jogadores || eu; IF l[2] = 2 THEN g := public.v65_inicia(g); END IF;
  ELSIF NOT eu = ANY (g.jogadores) THEN RAISE EXCEPTION 'not_playing' USING ERRCODE = '42501';
  ELSIF p_acao = 'sai' THEN r := pg_catalog.array_remove(g.jogadores, eu);
    IF g.status = 'aberta' THEN g.jogadores := r; IF pg_catalog.cardinality(g.jogadores) = 0 THEN g.status := 'cancelada'; ELSIF g.criador = eu THEN g.criador := g.jogadores[1]; END IF;
    ELSIF g.status = 'ativa' THEN IF pg_catalog.cardinality(r) < 2 THEN g.status := 'fim'; g.vencedor := r[1]; g.vez := NULL; g.estado := g.estado || pg_catalog.jsonb_build_object('desistiu', eu); g.placar := g.placar || pg_catalog.jsonb_build_object(g.vencedor::text, coalesce((g.placar->>(g.vencedor::text))::integer, 0) + 1);
      ELSE IF g.vez = eu THEN g.vez := public.v65_seguinte(g.jogadores, eu, 1); END IF; g.jogadores := r; IF g.segredo ? 'maos' THEN g.segredo := pg_catalog.jsonb_set(g.segredo, '{monte}', (g.segredo->'monte') || coalesce(g.segredo->'maos'->(eu::text), '[]')); g.segredo := g.segredo #- ARRAY['maos', eu::text]; END IF; END IF; END IF;
  ELSIF p_acao = 'comeca' THEN IF g.status <> 'aberta' THEN RETURN public.v65_visto(g, eu); END IF; IF pg_catalog.cardinality(g.jogadores) < l[1] THEN RAISE EXCEPTION 'need_players' USING ERRCODE = '22023'; END IF; g := public.v65_inicia(g);
  ELSIF p_acao = 'denovo' THEN IF g.status <> 'fim' THEN RETURN public.v65_visto(g, eu); END IF;
    -- em grupo, quem desistiu sai da mesa e ela reabre
    IF g.estado ? 'desistiu' AND (SELECT kind FROM public.conversations WHERE id = g.conversation_id) <> 'direct' THEN g.jogadores := pg_catalog.array_remove(g.jogadores, (g.estado->>'desistiu')::uuid); g.status := 'aberta'; g.estado := '{}'; g.segredo := '{}'; g.vez := NULL; g.vencedor := NULL;
    ELSE g := public.v65_inicia(g); END IF;
  -- alguém sumiu no meio da partida em grupo: depois de um minuto e meio, passa a vez
  ELSIF p_acao = 'pula' THEN IF g.status <> 'ativa' OR g.vez IS NULL OR g.vez = eu OR pg_catalog.cardinality(g.jogadores) < 3 OR g.updated_at > pg_catalog.now() - interval '85 seconds' THEN RETURN public.v65_visto(g, eu); END IF;
    g.estado := g.estado || pg_catalog.jsonb_build_object('fez', pg_catalog.jsonb_build_object('q', g.vez, 'a', 'passa')) || CASE WHEN g.tipo = 'cores' THEN '{"comprou":false}'::jsonb ELSE '{}' END; g.vez := public.v65_seguinte(g.jogadores, g.vez, CASE WHEN g.tipo = 'cores' THEN (g.estado->>'sentido')::integer ELSE 1 END);
  ELSIF p_acao = 'opcoes' THEN IF g.status <> 'aberta' OR g.criador <> eu OR pg_catalog.length(coalesce(p_opcoes, '{}')::text) > 2000 THEN RETURN public.v65_visto(g, eu); END IF; g.opcoes := g.opcoes || (coalesce(p_opcoes, '{}') - 'rodada');
  ELSE RAISE EXCEPTION 'invalid_action' USING ERRCODE = '22023'; END IF;
  g.ultimo := eu; g.versao := g.versao + 1;
  UPDATE public.looply_partidas SET jogadores = g.jogadores, status = g.status, criador = g.criador, estado = g.estado, segredo = g.segredo, vez = g.vez, ultimo = g.ultimo, versao = g.versao, vencedor = g.vencedor, placar = g.placar, opcoes = g.opcoes, updated_at = pg_catalog.now() WHERE id = g.id;
  RETURN public.v65_visto(g, eu);
END $function$;

-- jogos em que todo mundo vê tudo: só quem está na vez joga, e só sobre a última versão
CREATE OR REPLACE FUNCTION public.v65_jogo_lance(p_id uuid, p_versao integer, p_estado jsonb, p_vez uuid, p_fim boolean DEFAULT false, p_vencedor uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); g public.looply_partidas;
BEGIN
  SELECT * INTO g FROM public.looply_partidas WHERE id = p_id FOR UPDATE; IF g.id IS NULL OR eu IS NULL OR NOT public.v3_is_conversation_member(g.conversation_id) THEN RAISE EXCEPTION 'game_unavailable' USING ERRCODE = '42501'; END IF;
  IF g.tipo NOT IN ('damas', 'xadrez', 'ligue4', 'pontinhos', 'memoria') OR g.status <> 'ativa' OR g.vez IS DISTINCT FROM eu OR g.versao <> p_versao THEN RETURN public.v65_visto(g, eu) || '{"recusado":true}'; END IF;
  IF pg_catalog.jsonb_typeof(p_estado) <> 'object' OR pg_catalog.length(p_estado::text) > 16000 OR NOT p_fim AND NOT coalesce(p_vez = ANY (g.jogadores), false) OR p_vencedor IS NOT NULL AND NOT p_vencedor = ANY (g.jogadores) THEN RAISE EXCEPTION 'invalid_move' USING ERRCODE = '22023'; END IF;
  g.estado := CASE WHEN g.tipo = 'memoria' THEN p_estado || pg_catalog.jsonb_build_object('cartas', g.estado->'cartas') ELSE p_estado END; g.versao := g.versao + 1; g.ultimo := eu;
  IF p_fim THEN g.status := 'fim'; g.vez := NULL; g.vencedor := p_vencedor; IF p_vencedor IS NOT NULL THEN g.placar := g.placar || pg_catalog.jsonb_build_object(p_vencedor::text, coalesce((g.placar->>(p_vencedor::text))::integer, 0) + 1); END IF; ELSE g.vez := p_vez; END IF;
  UPDATE public.looply_partidas SET status = g.status, estado = g.estado, vez = g.vez, ultimo = eu, versao = g.versao, vencedor = g.vencedor, placar = g.placar, updated_at = pg_catalog.now() WHERE id = g.id; RETURN public.v65_visto(g, eu);
END $function$;

CREATE OR REPLACE FUNCTION public.v65_seguinte(j uuid[], u uuid, passo integer) RETURNS uuid LANGUAGE sql IMMUTABLE SET search_path TO '' AS $function$ SELECT j[1 + (((pg_catalog.array_position(j, u) - 1 + passo) % pg_catalog.cardinality(j)) + pg_catalog.cardinality(j)) % pg_catalog.cardinality(j)] $function$;

-- Cores e Dominó: as regras ficam aqui, porque a mão de cada um é segredo
CREATE OR REPLACE FUNCTION public.v65_jogo_carta(p_id uuid, p_acao text, p_i integer DEFAULT NULL, p_x text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); g public.looply_partidas; mao jsonb; monte jsonb; c text; cor text; v text; passo integer; sen integer; alvo uuid; q integer; peca jsonb; a integer; b integer; pa integer; pb integer; venc uuid; menor integer; s integer; u uuid; descarte jsonb;
BEGIN
  SELECT * INTO g FROM public.looply_partidas WHERE id = p_id FOR UPDATE; IF g.id IS NULL OR eu IS NULL OR NOT public.v3_is_conversation_member(g.conversation_id) THEN RAISE EXCEPTION 'game_unavailable' USING ERRCODE = '42501'; END IF;
  IF g.tipo NOT IN ('cores', 'domino') OR g.status <> 'ativa' OR g.vez IS DISTINCT FROM eu THEN RETURN public.v65_visto(g, eu) || '{"recusado":true}'; END IF;
  mao := g.segredo->'maos'->(eu::text); monte := g.segredo->'monte';
  IF g.tipo = 'cores' THEN sen := (g.estado->>'sentido')::integer; descarte := coalesce(g.segredo->'descarte', '[]');
    IF p_acao = 'joga' THEN
      c := mao->>p_i; IF c IS NULL THEN RETURN public.v65_visto(g, eu) || '{"recusado":true}'; END IF; cor := pg_catalog.left(c, 1); v := pg_catalog.right(c, 1);
      IF cor = 'x' THEN IF coalesce(p_x, '') NOT IN ('a', 'b', 'c', 'd') THEN RAISE EXCEPTION 'pick_color' USING ERRCODE = '22023'; END IF;
      ELSIF cor <> g.estado->>'cor' AND v <> pg_catalog.right(g.estado->>'mesa', 1) OR (g.estado->>'mesa') LIKE 'x%' AND cor <> g.estado->>'cor' THEN RETURN public.v65_visto(g, eu) || '{"recusado":true}'; END IF;
      mao := mao - p_i; descarte := descarte || pg_catalog.to_jsonb(g.estado->>'mesa'); passo := 1; q := 0;
      IF cor <> 'x' AND v = 'v' THEN IF pg_catalog.cardinality(g.jogadores) = 2 THEN passo := 2; ELSE sen := -sen; END IF; ELSIF cor <> 'x' AND v = 'p' THEN passo := 2; ELSIF cor <> 'x' AND v = 'm' THEN passo := 2; q := 2; ELSIF c = 'xq' THEN passo := 2; q := 4; END IF;
      alvo := public.v65_seguinte(g.jogadores, eu, sen); g.segredo := pg_catalog.jsonb_set(g.segredo, ARRAY['maos', eu::text], mao);
      g.estado := g.estado || pg_catalog.jsonb_build_object('mesa', c, 'cor', CASE WHEN cor = 'x' THEN p_x ELSE cor END, 'sentido', sen, 'comprou', false, 'fez', pg_catalog.jsonb_build_object('q', eu, 'a', 'joga', 'c', c, 'alvo', CASE WHEN passo = 2 THEN alvo END, 'n', q));
      IF pg_catalog.jsonb_array_length(mao) = 0 THEN venc := eu; END IF;
    ELSIF p_acao = 'compra' AND NOT (g.estado->>'comprou')::boolean THEN alvo := eu; q := 1; passo := 0; g.estado := g.estado || pg_catalog.jsonb_build_object('comprou', true, 'fez', pg_catalog.jsonb_build_object('q', eu, 'a', 'compra', 'n', 1));
    ELSIF p_acao = 'passa' AND (g.estado->>'comprou')::boolean THEN q := 0; passo := 1; g.estado := g.estado || pg_catalog.jsonb_build_object('comprou', false, 'fez', pg_catalog.jsonb_build_object('q', eu, 'a', 'passa'));
    ELSE RETURN public.v65_visto(g, eu) || '{"recusado":true}'; END IF;
    IF q > 0 THEN IF pg_catalog.jsonb_array_length(monte) < q THEN monte := monte || public.v65_mistura(descarte); descarte := '[]'; END IF;
      g.segredo := pg_catalog.jsonb_set(g.segredo, ARRAY['maos', alvo::text], (g.segredo->'maos'->(alvo::text)) || coalesce((SELECT pg_catalog.jsonb_agg(x) FROM pg_catalog.jsonb_array_elements(monte) WITH ORDINALITY t(x, o) WHERE o <= q), '[]')); monte := coalesce((SELECT pg_catalog.jsonb_agg(x ORDER BY o) FROM pg_catalog.jsonb_array_elements(monte) WITH ORDINALITY t(x, o) WHERE o > q), '[]'); END IF;
    g.segredo := g.segredo || pg_catalog.jsonb_build_object('monte', monte, 'descarte', descarte); IF passo > 0 THEN g.vez := public.v65_seguinte(g.jogadores, eu, sen * passo); END IF;
  ELSE -- dominó
    pa := (g.estado->'pontas'->>0)::integer; pb := (g.estado->'pontas'->>1)::integer;
    IF p_acao = 'joga' THEN peca := mao->p_i; IF peca IS NULL THEN RETURN public.v65_visto(g, eu) || '{"recusado":true}'; END IF; a := (peca->>0)::integer; b := (peca->>1)::integer;
      IF pa IS NULL THEN IF g.estado->>'saida' IS NOT NULL AND (a <> b OR a <> (g.estado->>'saida')::integer) THEN RETURN public.v65_visto(g, eu) || '{"recusado":true}'; END IF; g.estado := g.estado || pg_catalog.jsonb_build_object('mesa', pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_array(a, b)), 'pontas', pg_catalog.jsonb_build_array(a, b));
      ELSIF p_x = 'e' AND pa IN (a, b) THEN IF b <> pa THEN s := a; a := b; b := s; END IF; g.estado := g.estado || pg_catalog.jsonb_build_object('mesa', pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_array(a, b)) || (g.estado->'mesa'), 'pontas', pg_catalog.jsonb_build_array(a, pb), 'e', coalesce((g.estado->>'e')::integer, 0) + 1);
      ELSIF p_x = 'd' AND pb IN (a, b) THEN IF a <> pb THEN s := a; a := b; b := s; END IF; g.estado := g.estado || pg_catalog.jsonb_build_object('mesa', (g.estado->'mesa') || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_array(a, b)), 'pontas', pg_catalog.jsonb_build_array(pa, b));
      ELSE RETURN public.v65_visto(g, eu) || '{"recusado":true}'; END IF;
      mao := mao - p_i; g.segredo := pg_catalog.jsonb_set(g.segredo, ARRAY['maos', eu::text], mao); g.estado := g.estado || pg_catalog.jsonb_build_object('passes', 0, 'fez', pg_catalog.jsonb_build_object('q', eu, 'a', 'joga', 'l', p_x)); IF pg_catalog.jsonb_array_length(mao) = 0 THEN venc := eu; END IF; g.vez := public.v65_seguinte(g.jogadores, eu, 1);
    ELSIF p_acao = 'compra' AND pa IS NOT NULL AND pg_catalog.jsonb_array_length(monte) > 0 AND NOT EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(mao) x WHERE (x->>0)::integer IN (pa, pb) OR (x->>1)::integer IN (pa, pb)) THEN
      g.segredo := pg_catalog.jsonb_set(g.segredo, ARRAY['maos', eu::text], mao || pg_catalog.jsonb_build_array(monte->0)) || pg_catalog.jsonb_build_object('monte', monte - 0); g.estado := g.estado || pg_catalog.jsonb_build_object('fez', pg_catalog.jsonb_build_object('q', eu, 'a', 'compra'));
    ELSIF p_acao = 'passa' AND pa IS NOT NULL AND pg_catalog.jsonb_array_length(monte) = 0 AND NOT EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(mao) x WHERE (x->>0)::integer IN (pa, pb) OR (x->>1)::integer IN (pa, pb)) THEN
      s := (g.estado->>'passes')::integer + 1; g.estado := g.estado || pg_catalog.jsonb_build_object('passes', s, 'fez', pg_catalog.jsonb_build_object('q', eu, 'a', 'passa')); g.vez := public.v65_seguinte(g.jogadores, eu, 1);
      -- jogo fechado: ganha quem tem menos pontos na mão
      IF s >= pg_catalog.cardinality(g.jogadores) THEN menor := 999; FOREACH u IN ARRAY g.jogadores LOOP SELECT coalesce(sum((x->>0)::integer + (x->>1)::integer), 0) INTO s FROM pg_catalog.jsonb_array_elements(g.segredo->'maos'->(u::text)) x; IF s < menor THEN menor := s; venc := u; ELSIF s = menor THEN venc := NULL; END IF; END LOOP; g.status := 'fim'; g.estado := g.estado || '{"fechado":true}'; END IF;
    ELSE RETURN public.v65_visto(g, eu) || '{"recusado":true}'; END IF;
  END IF;
  IF venc IS NOT NULL OR g.status = 'fim' THEN g.status := 'fim'; g.vencedor := venc; g.vez := NULL; IF venc IS NOT NULL THEN g.placar := g.placar || pg_catalog.jsonb_build_object(venc::text, coalesce((g.placar->>(venc::text))::integer, 0) + 1); END IF; END IF;
  g.versao := g.versao + 1; g.ultimo := eu;
  UPDATE public.looply_partidas SET status = g.status, estado = g.estado, segredo = g.segredo, vez = g.vez, ultimo = eu, versao = g.versao, vencedor = g.vencedor, placar = g.placar, updated_at = pg_catalog.now() WHERE id = g.id; RETURN public.v65_visto(g, eu);
END $function$;

-- Batalha naval: cada frota fica guardada aqui; o tiro é conferido no servidor
CREATE OR REPLACE FUNCTION public.v65_jogo_batalha(p_id uuid, p_acao text, p_d jsonb DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); g public.looply_partidas; o uuid; n jsonb; tam integer[]; cel integer[]; tiros integer[]; k integer; navio jsonb; acertou boolean := false; af jsonb; fundo boolean := false;
BEGIN
  SELECT * INTO g FROM public.looply_partidas WHERE id = p_id FOR UPDATE; IF g.id IS NULL OR eu IS NULL OR NOT eu = ANY (g.jogadores) THEN RAISE EXCEPTION 'game_unavailable' USING ERRCODE = '42501'; END IF;
  IF g.tipo <> 'batalha' OR g.status <> 'ativa' THEN RETURN public.v65_visto(g, eu) || '{"recusado":true}'; END IF; o := CASE WHEN g.jogadores[1] = eu THEN g.jogadores[2] ELSE g.jogadores[1] END;
  IF p_acao = 'frota' AND g.estado->>'fase' = 'frota' THEN
    -- cinco navios, retos, dentro do mar e sem um em cima do outro
    SELECT pg_catalog.array_agg(pg_catalog.jsonb_array_length(x) ORDER BY pg_catalog.jsonb_array_length(x)) INTO tam FROM pg_catalog.jsonb_array_elements(p_d) x; SELECT pg_catalog.array_agg(DISTINCT y::integer) INTO cel FROM pg_catalog.jsonb_array_elements(p_d) x, pg_catalog.jsonb_array_elements_text(x) y;
    IF tam IS DISTINCT FROM ARRAY[2,3,3,4,5] OR pg_catalog.cardinality(cel) <> 17 OR EXISTS (SELECT 1 FROM pg_catalog.unnest(cel) y WHERE y < 0 OR y > 99) OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(p_d) x WHERE NOT (SELECT (max(y::integer) - min(y::integer) = count(*) - 1 AND min(y::integer) / 10 = max(y::integer) / 10) OR (max(y::integer) - min(y::integer) = (count(*) - 1) * 10 AND count(DISTINCT y::integer % 10) = 1) FROM pg_catalog.jsonb_array_elements_text(x) y)) THEN RAISE EXCEPTION 'invalid_fleet' USING ERRCODE = '22023'; END IF;
    g.segredo := pg_catalog.jsonb_set(g.segredo, ARRAY['frotas', eu::text], p_d); IF g.segredo->'frotas' ? (o::text) THEN g.estado := g.estado || '{"fase":"tiros"}'; END IF;
  ELSIF p_acao = 'tiro' AND g.estado->>'fase' = 'tiros' AND g.vez = eu THEN
    k := (p_d)::text::integer; SELECT coalesce(pg_catalog.array_agg((x->>0)::integer), '{}') INTO tiros FROM pg_catalog.jsonb_array_elements(coalesce(g.estado->'tiros'->(eu::text), '[]')) x; IF k < 0 OR k > 99 OR k = ANY (tiros) THEN RETURN public.v65_visto(g, eu) || '{"recusado":true}'; END IF; tiros := tiros || k;
    FOR navio IN SELECT x FROM pg_catalog.jsonb_array_elements(g.segredo->'frotas'->(o::text)) x LOOP IF EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements_text(navio) y WHERE y::integer = k) THEN acertou := true; IF NOT EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements_text(navio) y WHERE NOT y::integer = ANY (tiros)) THEN fundo := true; af := coalesce(g.estado->'afundados'->(eu::text), '[]') || pg_catalog.jsonb_build_array(navio); g.estado := pg_catalog.jsonb_set(g.estado, ARRAY['afundados', eu::text], af); END IF; END IF; END LOOP;
    g.estado := pg_catalog.jsonb_set(g.estado, ARRAY['tiros', eu::text], coalesce(g.estado->'tiros'->(eu::text), '[]') || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_array(k, acertou))) || pg_catalog.jsonb_build_object('fez', pg_catalog.jsonb_build_object('q', eu, 'k', k, 'ok', acertou, 'fundo', fundo));
    IF fundo AND pg_catalog.jsonb_array_length(af) = 5 THEN g.status := 'fim'; g.vencedor := eu; g.vez := NULL; g.placar := g.placar || pg_catalog.jsonb_build_object(eu::text, coalesce((g.placar->>(eu::text))::integer, 0) + 1); ELSIF NOT acertou THEN g.vez := o; END IF;
  ELSE RETURN public.v65_visto(g, eu) || '{"recusado":true}'; END IF;
  g.versao := g.versao + 1; UPDATE public.looply_partidas SET status = g.status, estado = g.estado, segredo = g.segredo, vez = g.vez, ultimo = eu, versao = g.versao, vencedor = g.vencedor, placar = g.placar, updated_at = pg_catalog.now() WHERE id = g.id; RETURN public.v65_visto(g, eu);
END $function$;

-- Stop: letra, folha de cada um, correção em grupo e pontos
CREATE OR REPLACE FUNCTION public.v65_jogo_stop(p_id uuid, p_acao text, p_d jsonb DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); g public.looply_partidas; e jsonb; temas jsonb; letra text; t integer; u uuid; r text; n integer; pts jsonb; ganho jsonb := '{}'; total integer; rod integer; lim integer; iguais integer; contra integer; melhor integer := -1; quem uuid; empate boolean := false;
BEGIN
  SELECT * INTO g FROM public.looply_partidas WHERE id = p_id FOR UPDATE; IF g.id IS NULL OR eu IS NULL OR NOT eu = ANY (g.jogadores) THEN RAISE EXCEPTION 'game_unavailable' USING ERRCODE = '42501'; END IF;
  IF g.tipo <> 'stop' OR g.status <> 'ativa' THEN RETURN public.v65_visto(g, eu) || '{"recusado":true}'; END IF; e := g.estado; temas := coalesce(g.opcoes->'temas', '["Nome","Cidade ou país","Animal","Comida","Objeto","Filme ou série"]'); rod := (e->>'rodada')::integer; lim := coalesce((g.opcoes->>'rodadas')::integer, 3);
  IF p_acao = 'letra' AND e->>'fase' IN ('espera', 'pontos') THEN
    SELECT x INTO letra FROM pg_catalog.regexp_split_to_table('ABCDEFGIJLMNOPRSTV', '') x WHERE pg_catalog.strpos(e->>'usadas', x) = 0 ORDER BY gen_random_uuid() LIMIT 1;
    g.estado := e || pg_catalog.jsonb_build_object('fase', 'escreve', 'letra', letra, 'usadas', (e->>'usadas') || letra, 'rodada', rod + 1, 'ate', pg_catalog.now() + interval '100 seconds', 'parou', NULL, 'folhas', NULL, 'contra', '{}'::jsonb, 'ok', '[]'::jsonb, 'ganho', NULL); g.segredo := '{"folhas":{}}';
  ELSIF p_acao IN ('folha', 'stop') AND e->>'fase' = 'escreve' THEN
    IF pg_catalog.jsonb_typeof(p_d) = 'array' AND pg_catalog.length(p_d::text) < 3000 THEN g.segredo := pg_catalog.jsonb_set(g.segredo, ARRAY['folhas', eu::text], (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.left(pg_catalog.btrim(x), 40) ORDER BY o), '[]') FROM pg_catalog.jsonb_array_elements_text(p_d) WITH ORDINALITY q(x, o) WHERE o <= 12)); END IF;
    IF p_acao = 'stop' AND e->>'parou' IS NULL THEN g.estado := e || pg_catalog.jsonb_build_object('parou', eu, 'ate', pg_catalog.now() + interval '4 seconds'); END IF;
  ELSIF p_acao = 'fecha' AND e->>'fase' = 'escreve' AND pg_catalog.now() >= (e->>'ate')::timestamptz THEN g.estado := e || pg_catalog.jsonb_build_object('fase', 'corrige', 'folhas', g.segredo->'folhas');
  ELSIF p_acao = 'contra' AND e->>'fase' = 'corrige' THEN -- "tema:pessoa": tirar ou devolver o voto contra uma resposta
    r := p_d->>0; IF r !~ '^[0-9]{1,2}:[0-9a-f-]{36}$' THEN RAISE EXCEPTION 'invalid' USING ERRCODE = '22023'; END IF; pts := coalesce(e->'contra'->r, '[]');
    g.estado := pg_catalog.jsonb_set(e, ARRAY['contra', r], CASE WHEN pts ? (eu::text) THEN pts - (eu::text) ELSE pts || pg_catalog.to_jsonb(eu::text) END);
  ELSIF p_acao = 'ok' AND e->>'fase' = 'corrige' THEN IF NOT (e->'ok') ? (eu::text) THEN e := pg_catalog.jsonb_set(e, '{ok}', (e->'ok') || pg_catalog.to_jsonb(eu::text)); END IF; g.estado := e;
    IF pg_catalog.jsonb_array_length(e->'ok') >= pg_catalog.cardinality(g.jogadores) OR p_d = 'true' AND eu = g.criador THEN
      pts := coalesce(e->'pontos', '{}'); letra := pg_catalog.lower(e->>'letra');
      FOREACH u IN ARRAY g.jogadores LOOP total := 0;
        FOR t IN 0 .. pg_catalog.jsonb_array_length(temas) - 1 LOOP r := public.v60_sem_acento(e->'folhas'->(u::text)->>t); contra := coalesce(pg_catalog.jsonb_array_length(e->'contra'->(t || ':' || u::text)), 0);
          IF r <> '' AND pg_catalog.left(r, 1) = letra AND contra * 2 < pg_catalog.cardinality(g.jogadores) THEN SELECT count(*) INTO iguais FROM pg_catalog.unnest(g.jogadores) y WHERE y <> u AND public.v60_sem_acento(e->'folhas'->(y::text)->>t) = r; total := total + CASE WHEN iguais > 0 THEN 5 ELSE 10 END; END IF; END LOOP;
        ganho := ganho || pg_catalog.jsonb_build_object(u::text, total); pts := pts || pg_catalog.jsonb_build_object(u::text, coalesce((pts->>(u::text))::integer, 0) + total); END LOOP;
      g.estado := e || pg_catalog.jsonb_build_object('fase', 'pontos', 'pontos', pts, 'ganho', ganho);
      IF rod >= lim THEN FOREACH u IN ARRAY g.jogadores LOOP n := (pts->>(u::text))::integer; IF n > melhor THEN melhor := n; quem := u; empate := false; ELSIF n = melhor THEN empate := true; END IF; END LOOP; g.status := 'fim'; g.vencedor := CASE WHEN NOT empate THEN quem END; IF g.vencedor IS NOT NULL THEN g.placar := g.placar || pg_catalog.jsonb_build_object(quem::text, coalesce((g.placar->>(quem::text))::integer, 0) + 1); END IF; END IF; END IF;
  ELSE RETURN public.v65_visto(g, eu) || '{"recusado":true}'; END IF;
  g.versao := g.versao + 1; UPDATE public.looply_partidas SET status = g.status, estado = g.estado, segredo = g.segredo, ultimo = eu, versao = g.versao, vencedor = g.vencedor, placar = g.placar, updated_at = pg_catalog.now() WHERE id = g.id; RETURN public.v65_visto(g, eu);
END $function$;
CREATE OR REPLACE FUNCTION public.v60_sem_acento(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO '' AS $function$ SELECT pg_catalog.lower(pg_catalog.btrim(pg_catalog.translate(coalesce(p, ''), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç', 'AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc'))) $function$;

DO $do$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['v65_jogo_ver(uuid)','v65_jogos(uuid)','v65_jogo_cria(uuid,text,jsonb)','v65_jogo_mesa(uuid,text,jsonb)','v65_jogo_lance(uuid,integer,jsonb,uuid,boolean,uuid)','v65_jogo_carta(uuid,text,integer,text)','v65_jogo_batalha(uuid,text,jsonb)','v65_jogo_stop(uuid,text,jsonb)'] LOOP EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC', f); EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', f); END LOOP;
  FOREACH f IN ARRAY ARRAY['v65_gente(text)','v65_mistura(jsonb)','v65_visto(public.looply_partidas,uuid)','v65_inicia(public.looply_partidas)','v65_seguinte(uuid[],uuid,integer)','v60_sem_acento(text)'] LOOP EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC', f); END LOOP;
END $do$;

-- avisos dos jogos: convite no grupo e "sua vez", só para quem não está com o Looply aberto
CREATE OR REPLACE FUNCTION public.v65_nome(p_tipo text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO '' AS $function$ SELECT coalesce(('{"damas":"Damas","xadrez":"Xadrez","ligue4":"Ligue 4","batalha":"Batalha naval","pontinhos":"Pontinhos","memoria":"Memória","domino":"Dominó","cores":"Cores","stop":"Stop"}'::jsonb)->>p_tipo, 'jogo') $function$;
REVOKE ALL ON FUNCTION public.v65_nome(text) FROM PUBLIC;
DO $m$ DECLARE d text; x text := $x$
  UNION ALL
  SELECT 'partida',md5('pa:'||p.id::text||':'||p.versao::text)::uuid,'game',p.id,p.conversation_id,t.id,t.fcm_token,p.updated_at
    FROM public.looply_partidas p JOIN public.looply_push_alvos t ON t.user_id=p.vez
   WHERE p.status='ativa' AND p.vez IS DISTINCT FROM p.ultimo AND NOT (p.tipo='batalha' AND p.estado->>'fase'='frota') AND p.updated_at>now()-interval '20 minutes'
     AND NOT EXISTS (SELECT 1 FROM public.chat_presence_sessions s WHERE s.user_id=p.vez AND s.last_seen_at>now()-interval '45 seconds')
  UNION ALL
  SELECT 'partida',md5('pc:'||p.id::text||':'||m.user_id::text)::uuid,'game',p.id,p.conversation_id,t.id,t.fcm_token,p.created_at
    FROM public.looply_partidas p JOIN public.conversation_participants m ON m.conversation_id=p.conversation_id AND m.user_id<>p.criador JOIN public.looply_push_alvos t ON t.user_id=m.user_id
   WHERE (p.status='aberta' AND NOT m.user_id=ANY(p.jogadores) OR p.status='ativa' AND p.tipo IN ('batalha','stop') AND p.ultimo=p.criador AND p.versao=0) AND p.created_at>now()-interval '30 minutes'
$x$; BEGIN
  d := pg_get_functiondef('public.v63_push_atividade()'::regprocedure);
  IF strpos(d, 'looply_partidas') = 0 THEN d := rtrim(d, E' \n'); d := rtrim(left(d, length(d) - 10), E' \n') || x || '$function$'; EXECUTE d; END IF;
  d := pg_get_functiondef('public.v63_push_candidatos()'::regprocedure);
  IF strpos(d, 'looply_partidas') = 0 THEN
    d := replace(d, $q$WHEN e.source='jogo' THEN 'jogos'$q$, $q$WHEN e.source IN ('jogo','partida') THEN 'jogos'$q$);
    d := replace(d, $q$WHEN 'follow' THEN e.resource_id$q$, $q$WHEN 'follow' THEN e.resource_id
      WHEN 'partida' THEN (SELECT coalesce(g.ultimo, g.criador) FROM public.looply_partidas g WHERE g.id=e.resource_id)$q$);
    d := replace(d, $q$ SELECT e.source,e.event_id,e.kind,$q$, $q$ SELECT CASE WHEN e.source='partida' THEN 'jogo' ELSE e.source END,e.event_id,e.kind,$q$);
    d := replace(d, $q$WHEN e.source='activity' THEN (SELECT LEFT(n.preview,160)$q$, $q$WHEN e.source='partida' THEN (SELECT CASE WHEN g.status='aberta' OR g.tipo='stop' OR g.estado->>'fase'='frota' THEN 'Chamou você para jogar ' ELSE 'Sua vez: ' END || public.v65_nome(g.tipo) FROM public.looply_partidas g WHERE g.id=e.resource_id)
             WHEN e.source='activity' THEN (SELECT LEFT(n.preview,160)$q$);
    IF (length(d) - length(replace(d, 'looply_partidas', ''))) / 15 < 2 OR strpos(d, '''jogo'',''partida''') = 0 OR strpos(d, 'THEN ''jogo'' ELSE e.source') = 0 THEN RAISE EXCEPTION 'avisos diferentes'; END IF; EXECUTE d; END IF;
END $m$;
-- o painel do ADM também mostra as partidas novas
DO $m$ DECLARE d text; BEGIN d := pg_get_functiondef('public.v64_adm_tempo(timestamptz,text[],uuid,integer)'::regprocedure);
  IF strpos(d, 'looply_partidas') = 0 THEN d := replace(d, $q$    UNION ALL (SELECT 'abriu', x.created_at$q$, $q$    UNION ALL (SELECT 'jogo', x.created_at, x.criador, CASE WHEN pg_catalog.cardinality(x.jogadores) = 2 THEN (SELECT y FROM pg_catalog.unnest(x.jogadores) y WHERE y <> x.criador LIMIT 1) END, x.conversation_id, public.v65_nome(x.tipo) FROM public.looply_partidas x WHERE x.created_at < a AND (q IS NULL OR q = ANY (x.jogadores)) AND (p_tipos IS NULL OR 'jogo' = ANY (p_tipos)) ORDER BY x.created_at DESC LIMIT n)
    UNION ALL (SELECT 'abriu', x.created_at$q$); IF strpos(d, 'looply_partidas') = 0 THEN RAISE EXCEPTION 'painel diferente'; END IF; EXECUTE d; END IF; END $m$;
-- quem está em outra tela fica sabendo na hora que chegou a vez
DO $m$ DECLARE d text; BEGIN d := pg_get_functiondef('public.v60_pulse()'::regprocedure);
  IF strpos(d, 'looply_partidas') = 0 THEN d := regexp_replace(d, $q$\('jogos',\s*\(SELECT concat_ws\('\|',$q$, $q$('jogos', (SELECT concat_ws('|', (SELECT concat_ws(',', count(*), sum(x.versao), max(x.updated_at)) FROM public.looply_partidas x WHERE x.conversation_id = ANY (cs)),$q$); IF strpos(d, 'looply_partidas') = 0 THEN RAISE EXCEPTION 'pulso diferente'; END IF; EXECUTE d; END IF; END $m$;
-- ADM: partidas novas no painel de jogos
CREATE OR REPLACE FUNCTION public.v65_adm_jogos(p_encerra uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  IF public.looply_legacy_uid() IS DISTINCT FROM public.v60_admin_id() THEN RAISE EXCEPTION 'admin_required' USING ERRCODE = '42501'; END IF;
  IF p_encerra IS NOT NULL THEN UPDATE public.looply_partidas SET status = 'cancelada', vez = NULL, versao = versao + 1, updated_at = pg_catalog.now() WHERE id = p_encerra AND status IN ('aberta', 'ativa'); END IF;
  RETURN (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', x.id, 'game_type', x.tipo, 'status', x.status, 'created_at', x.created_at, 'em', x.updated_at, 'jogadores', x.jogadores, 'vencedor', x.vencedor) ORDER BY x.updated_at DESC), '[]') FROM (SELECT * FROM public.looply_partidas ORDER BY updated_at DESC LIMIT 60) x);
END $function$;
REVOKE ALL ON FUNCTION public.v65_adm_jogos(uuid) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.v65_adm_jogos(uuid) TO authenticated;
