-- v71: conversa e jogos pela linha direta. O banco guarda e confere; quem entrega na hora é a sala direta.
-- Nada é apagado: só funções novas, mais leves, e um filtro a mais na lista de avisos.

-- quem eu sou e quem está nesta conversa (a sala direta pergunta uma vez e guarda)
CREATE OR REPLACE FUNCTION public.v71_quem(p_c uuid DEFAULT NULL::uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT CASE WHEN e.eu IS NULL THEN NULL WHEN p_c IS NULL THEN pg_catalog.jsonb_build_object('eu', e.eu, 'com', (SELECT coalesce(pg_catalog.jsonb_agg(DISTINCT o.user_id), '[]') FROM public.conversation_participants a JOIN public.conversation_participants o ON o.conversation_id = a.conversation_id AND o.user_id <> a.user_id WHERE a.user_id = e.eu), 'adm', coalesce(public.v3_self_is_admin(), false))
    ELSE (SELECT pg_catalog.jsonb_build_object('eu', e.eu, 'kind', c.kind, 'nome', c.subject, 'm', x.m, 'jogos', public.v47_feature_enabled('games'))
      FROM public.conversations c, LATERAL (SELECT pg_catalog.jsonb_agg(p.user_id) m, pg_catalog.bool_or(p.user_id = e.eu) dentro FROM public.conversation_participants p WHERE p.conversation_id = c.id) x WHERE c.id = p_c AND x.dentro) END
  FROM (SELECT public.looply_legacy_uid() eu) e
$function$;

-- a conversa aberta inteira em um pedido só; se nada mudou, a resposta é uma linha
CREATE OR REPLACE FUNCTION public.v71_sala(p_id uuid, p_lim integer DEFAULT 50, p_h text DEFAULT NULL::text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); corte timestamptz; r jsonb; k text; ids uuid[]; tipo text; lim integer := least(greatest(coalesce(p_lim, 50), 1), 2000);
BEGIN
  IF eu IS NULL THEN RAISE EXCEPTION 'login_required' USING ERRCODE = '42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.conversation_participants p WHERE p.conversation_id = p_id AND p.user_id = eu) OR NOT public.looply_maintenance_allowed() THEN RETURN NULL; END IF;
  SELECT c.kind INTO tipo FROM public.conversations c WHERE c.id = p_id;
  SELECT s.cleared_before INTO corte FROM public.chat_ultra_member_state s WHERE s.user_id = eu AND s.conversation_id = p_id;
  SELECT pg_catalog.array_agg(z.id ORDER BY z.created_at DESC) INTO ids FROM (SELECT m.id, m.created_at FROM public.chat_messages m WHERE m.conversation_id = p_id AND (m.expires_at IS NULL OR m.expires_at > pg_catalog.now()) AND (corte IS NULL OR m.created_at > corte)
    AND NOT EXISTS (SELECT 1 FROM public.chat_message_hidden h WHERE h.user_id = eu AND h.message_id = m.id) ORDER BY m.created_at DESC LIMIT lim) z; ids := coalesce(ids, '{}');
  SELECT pg_catalog.jsonb_build_object(
    'm', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(m) || pg_catalog.jsonb_build_object(
        'chat_media', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x)), '[]') FROM public.chat_media x WHERE x.message_id = m.id AND x.conversation_id = p_id),
        'chat_message_reactions', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x)), '[]') FROM public.chat_message_reactions x WHERE x.message_id = m.id),
        'chat_sticker_messages', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x)), '[]') FROM public.chat_sticker_messages x WHERE x.message_id = m.id)) ORDER BY m.created_at DESC), '[]') FROM public.chat_messages m WHERE m.id = ANY (ids)),
    'fl', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('message_id', f.message_id, 'saved', f.saved_at IS NOT NULL, 'pinned', f.pinned_at IS NOT NULL) ORDER BY greatest(f.saved_at, f.pinned_at) DESC NULLS LAST), '[]') FROM public.chat_message_flags f WHERE f.user_id = eu AND f.conversation_id = p_id AND (f.saved_at IS NOT NULL OR f.pinned_at IS NOT NULL)),
    'bl', CASE WHEN tipo IN ('direct', 'letter') THEN (SELECT pg_catalog.jsonb_build_object('conversation_id', p_id, 'blocked_by_me', coalesce(pg_catalog.bool_or(b.user_id = eu), false), 'can_chat', count(b.user_id) = 0) FROM public.conversation_participants o LEFT JOIN public.chat_user_blocks b ON b.user_id = eu AND b.blocked_user_id = o.user_id OR b.blocked_user_id = eu AND b.user_id = o.user_id WHERE o.conversation_id = p_id AND o.user_id <> eu) END,
    'st', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('message_id', s.message_id, 'story_id', s.story_id)), '[]') FROM public.story_replies s WHERE s.conversation_id = p_id AND s.message_id = ANY (ids)),
    'en', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('message_id', v.message_id, 'user_id', v.user_id, 'option_index', v.option_index)), '[]') FROM public.chat_poll_votes v WHERE v.message_id = ANY (ids)),
    'dg', (SELECT coalesce(pg_catalog.jsonb_agg(t.user_id), '[]') FROM public.chat_typing_state t WHERE t.conversation_id = p_id AND t.user_id <> eu AND t.last_typed_at > pg_catalog.now() - interval '9 seconds'),
    'nl', EXISTS (SELECT 1 FROM public.chat_notifications n WHERE n.user_id = eu AND n.conversation_id = p_id AND n.read_at IS NULL),
    'jg', (SELECT coalesce(pg_catalog.jsonb_agg(j - 'em' - 'vencedor'), '[]') FROM pg_catalog.jsonb_array_elements(public.v65_jogos(p_id)) j WHERE j->>'status' IN ('aberta', 'ativa'))) INTO r;
  k := pg_catalog.md5(r::text); IF k = p_h THEN RETURN pg_catalog.jsonb_build_object('h', k); END IF; RETURN r || pg_catalog.jsonb_build_object('h', k);
END $function$;

-- a lista de conversas, com as mesmas regras de antes e sem repetir a conferência a cada linha
CREATE OR REPLACE FUNCTION public.v71_salas(p_h text DEFAULT NULL::text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); r jsonb; k text;
BEGIN
  IF eu IS NULL THEN RAISE EXCEPTION 'login_required' USING ERRCODE = '42501'; END IF; IF NOT public.looply_maintenance_allowed() THEN RETURN pg_catalog.jsonb_build_object('h', '', 'l', '[]'::jsonb); END IF;
  SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(m) || pg_catalog.jsonb_build_object(
    'conversation_participants', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('user_id', p.user_id, 'last_read_at', p.last_read_at)), '[]') FROM public.conversation_participants p WHERE p.conversation_id = m.id),
    'last', (SELECT pg_catalog.jsonb_build_object('id', x.id, 'conversation_id', x.conversation_id, 'sender_id', x.sender_id, 'body', pg_catalog.left(x.body, 220), 'created_at', x.created_at, 'read_at', x.read_at, 'delivered_at', x.delivered_at,
        'chat_media', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('mime_type', k2.mime_type)), '[]') FROM public.chat_media k2 WHERE k2.message_id = x.id), 'chat_sticker_messages', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('sticker_id', k2.sticker_id)), '[]') FROM public.chat_sticker_messages k2 WHERE k2.message_id = x.id))
      FROM (SELECT y.* FROM public.chat_messages y WHERE y.conversation_id = m.id AND (y.expires_at IS NULL OR y.expires_at > pg_catalog.now()) AND (s.cleared_before IS NULL OR y.created_at > s.cleared_before) AND NOT EXISTS (SELECT 1 FROM public.chat_message_hidden h WHERE h.user_id = eu AND h.message_id = y.id) ORDER BY y.created_at DESC LIMIT 1) x),
    'undelivered', EXISTS (SELECT 1 FROM public.chat_messages y WHERE y.conversation_id = m.id AND y.sender_id <> eu AND y.delivered_at IS NULL AND (y.expires_at IS NULL OR y.expires_at > pg_catalog.now()) AND (s.cleared_before IS NULL OR y.created_at > s.cleared_before)),
    'unread', (SELECT count(*) FROM public.chat_notifications n WHERE n.user_id = eu AND n.conversation_id = m.id AND n.read_at IS NULL),
    'pref', (SELECT pg_catalog.to_jsonb(f) - 'user_id' FROM public.chat_ultra_preferences f WHERE f.conversation_id = m.id AND f.user_id = eu LIMIT 1),
    'nickname', (SELECT k2.nickname FROM public.conversation_nicknames k2 WHERE k2.conversation_id = m.id AND k2.user_id = eu LIMIT 1),
    'state', pg_catalog.jsonb_build_object('ttl_seconds', coalesce((SELECT e.ttl_seconds FROM public.chat_ultra_room_expiry e WHERE e.conversation_id = m.id), 0), 'cleared_before', s.cleared_before, 'hidden_at', s.hidden_at, 'unread_reminder', coalesce(s.unread_reminder, false)),
    'draft', (SELECT pg_catalog.left(d.body, 400) FROM public.chat_ultra_drafts d WHERE d.conversation_id = m.id AND d.user_id = eu AND pg_catalog.length(d.body) > 0),
    'cover', (SELECT g.storage_path FROM public.group_covers g WHERE g.conversation_id = m.id),
    'fav', EXISTS (SELECT 1 FROM public.conversation_favorites f WHERE f.conversation_id = m.id AND f.user_id = eu),
    'barra', m.kind <> 'group' AND EXISTS (SELECT 1 FROM public.conversation_participants o JOIN public.chat_user_blocks b ON b.user_id = eu AND b.blocked_user_id = o.user_id WHERE o.conversation_id = m.id)) ORDER BY m.updated_at DESC), '[]') INTO r
  FROM (SELECT c.* FROM public.conversations c JOIN public.conversation_participants p ON p.conversation_id = c.id AND p.user_id = eu ORDER BY c.updated_at DESC LIMIT 200) m LEFT JOIN public.chat_ultra_member_state s ON s.conversation_id = m.id AND s.user_id = eu;
  k := pg_catalog.md5(r::text); IF k = p_h THEN RETURN pg_catalog.jsonb_build_object('h', k); END IF; RETURN pg_catalog.jsonb_build_object('h', k, 'l', r);
END $function$;

-- tudo que o aplicativo precisa para abrir, em um pedido só
CREATE OR REPLACE FUNCTION public.v71_entrada() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); adm boolean := coalesce(public.v3_self_is_admin(), false);
BEGIN
  IF eu IS NULL THEN RETURN NULL; END IF;
  RETURN pg_catalog.jsonb_build_object('me', (SELECT pg_catalog.to_jsonb(p) FROM public.profiles p WHERE p.id = eu), 'admin', adm, 'manut', public.looply_maintenance_status(), 'aviso', (SELECT s.maintenance_message FROM public.app_settings s LIMIT 1), 'convites', public.v60_invites_state(),
    'feat', (SELECT coalesce(pg_catalog.jsonb_object_agg(f.feature, f.enabled), '{}') FROM public.looply_admin_feature_flags f),
    'nivel', CASE WHEN adm THEN 0 ELSE (public.v67_consumo()->>'nivel')::integer END,
    'gente', CASE WHEN public.looply_maintenance_allowed() OR adm THEN (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar_path', p.avatar_path, 'bio', p.bio, 'profile_visibility', p.profile_visibility, 'playlist_url', p.playlist_url, 'created_at', p.created_at)), '[]') FROM (SELECT * FROM public.profiles LIMIT 1000) p) ELSE '[]'::jsonb END);
END $function$;

-- ---------- notificações: direto em quem recebe, sem recalcular as últimas duas horas ----------
CREATE OR REPLACE FUNCTION public.v71_aceita_aviso(p_user uuid, p_grupo text, p_sempre boolean DEFAULT false) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT coalesce((SELECT NOT (p_grupo = ANY (f.desligados)) AND (p_sempre OR f.quieto_de IS NULL OR f.quieto_ate IS NULL OR f.quieto_de = f.quieto_ate OR NOT (CASE WHEN f.quieto_de < f.quieto_ate THEN h.m >= f.quieto_de AND h.m < f.quieto_ate ELSE h.m >= f.quieto_de OR h.m < f.quieto_ate END))
    FROM public.looply_push_prefs f CROSS JOIN (SELECT (EXTRACT(hour FROM t) * 60 + EXTRACT(minute FROM t))::integer m FROM (SELECT pg_catalog.now() AT TIME ZONE 'America/Fortaleza' t) z) h WHERE f.user_id = p_user), true)
$function$;
CREATE OR REPLACE FUNCTION public.v71_push_chat(p_id uuid, p_de uuid DEFAULT NULL::uuid, p_pula uuid[] DEFAULT '{}'::uuid[])
RETURNS TABLE(event_id uuid, token_id uuid, fcm_token text, tipo text, kind text, conversation_id uuid, actor_id uuid, actor_name text, message_preview text, sala text, created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $function$
  WITH m AS MATERIALIZED (SELECT x.id, x.conversation_id, x.sender_id, x.created_at FROM public.chat_messages x WHERE x.id = p_id AND (p_de IS NULL OR x.sender_id = p_de) AND x.created_at > pg_catalog.now() - interval '10 minutes'),
  a AS MATERIALIZED (SELECT n.id, n.kind, n.preview, t.id token_id, t.fcm_token, t.tipo, n.user_id = ANY (p_pula) OR n.read_at IS NOT NULL pula, m.conversation_id, m.sender_id, m.created_at FROM m JOIN public.chat_notifications n ON n.message_id = m.id AND n.user_id <> m.sender_id JOIN public.looply_push_alvos t ON t.user_id = n.user_id
    WHERE public.v71_aceita_aviso(n.user_id, 'mensagens') AND NOT EXISTS (SELECT 1 FROM public.chat_ultra_preferences f WHERE f.user_id = n.user_id AND f.conversation_id = m.conversation_id AND f.is_muted)),
  -- cada aparelho recebe uma vez só, venha o pedido de onde vier
  c AS (INSERT INTO public.android_fcm_deliveries (source, event_id, token_id, status) SELECT 'chat', a.id, a.token_id, 'sent' FROM a ON CONFLICT (source, event_id, token_id) DO NOTHING RETURNING android_fcm_deliveries.event_id, android_fcm_deliveries.token_id)
  SELECT a.id, a.token_id, a.fcm_token, a.tipo, CASE WHEN EXISTS (SELECT 1 FROM public.chat_media k WHERE k.message_id = p_id AND k.mime_type LIKE 'audio/%') THEN 'voice' ELSE 'message' END, a.conversation_id, a.sender_id,
    pg_catalog.left(coalesce(nullif(pg_catalog.btrim(p.display_name), ''), nullif(pg_catalog.btrim(p.username), ''), 'Alguém'), 64), pg_catalog.left(pg_catalog.regexp_replace(pg_catalog.btrim(coalesce(a.preview, '')), '[[:cntrl:]]+', ' ', 'g'), 160), (SELECT pg_catalog.left(s.subject, 48) FROM public.conversations s WHERE s.id = a.conversation_id AND s.kind = 'group'), a.created_at
  FROM a JOIN c ON c.event_id = a.id AND c.token_id = a.token_id LEFT JOIN public.profiles p ON p.id = a.sender_id WHERE NOT a.pula
$function$;
-- ligação tocando: confere no banco que quem chama está mesmo chamando agora
CREATE OR REPLACE FUNCTION public.v71_push_liga(p_c uuid, p_de uuid)
RETURNS TABLE(event_id uuid, token_id uuid, fcm_token text, tipo text, conversation_id uuid, actor_id uuid, actor_name text, modo text, sala text, created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $function$
  WITH l AS MATERIALIZED (SELECT e.* FROM looply_migration.call_signal_events e WHERE e.conversation_id = p_c AND e.sender_id = p_de AND e.kind = 'signal' AND e.payload->>'type' IN ('offer', 'ring') AND e.created_at > pg_catalog.now() - interval '35 seconds' AND (e.expires_at IS NULL OR e.expires_at > pg_catalog.now()) ORDER BY e.id DESC LIMIT 1),
  a AS MATERIALIZED (SELECT pg_catalog.md5('cs:' || l.id::text)::uuid id, t.id token_id, t.fcm_token, t.tipo, l.payload->>'mode' modo, l.created_at FROM l JOIN public.conversation_participants p ON p.conversation_id = p_c AND p.user_id <> p_de JOIN public.looply_push_alvos t ON t.user_id = p.user_id
    WHERE public.v71_aceita_aviso(p.user_id, 'chamadas', true) AND NOT EXISTS (SELECT 1 FROM public.looply_call_presence v WHERE v.conversation_id = p_c AND v.user_id = p.user_id AND v.seen_at > pg_catalog.now() - interval '40 seconds')),
  c AS (INSERT INTO public.android_fcm_deliveries (source, event_id, token_id, status) SELECT 'incoming-call', a.id, a.token_id, 'sent' FROM a ON CONFLICT (source, event_id, token_id) DO NOTHING RETURNING android_fcm_deliveries.event_id, android_fcm_deliveries.token_id)
  SELECT a.id, a.token_id, a.fcm_token, a.tipo, p_c, p_de, pg_catalog.left(coalesce(nullif(pg_catalog.btrim(p.display_name), ''), nullif(pg_catalog.btrim(p.username), ''), 'Alguém'), 64), CASE WHEN a.modo = 'video' THEN 'video' ELSE 'audio' END, (SELECT pg_catalog.left(s.subject, 48) FROM public.conversations s WHERE s.id = p_c AND s.kind = 'group'), a.created_at
  FROM a JOIN c ON c.event_id = a.id AND c.token_id = a.token_id LEFT JOIN public.profiles p ON p.id = p_de
$function$;
-- aparelhos de algumas pessoas, para os avisos de jogo que a própria sala dispara (só quem é da conversa)
CREATE OR REPLACE FUNCTION public.v71_push_jogo(p_c uuid, p_de uuid, p_para uuid[])
RETURNS TABLE(token_id uuid, fcm_token text, tipo text, user_id uuid, actor_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT t.id, t.fcm_token, t.tipo, t.user_id, pg_catalog.left(coalesce(nullif(pg_catalog.btrim(p.display_name), ''), nullif(pg_catalog.btrim(p.username), ''), 'Alguém'), 64)
  FROM public.looply_push_alvos t JOIN public.conversation_participants m ON m.conversation_id = p_c AND m.user_id = t.user_id LEFT JOIN public.profiles p ON p.id = p_de WHERE t.user_id = ANY (p_para) AND public.v71_aceita_aviso(t.user_id, 'jogos')
$function$;
CREATE OR REPLACE FUNCTION public.v71_push_falhou(p_source text, p_ids jsonb) RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $function$
  WITH x AS (UPDATE public.android_fcm_deliveries d SET status = 'failed', updated_at = pg_catalog.now() FROM pg_catalog.jsonb_array_elements(p_ids) i WHERE d.source = p_source AND d.event_id = (i->>0)::uuid AND d.token_id = (i->>1)::uuid RETURNING 1) SELECT count(*)::integer FROM x
$function$;

-- velha e gartic também são partidas da sala direta
CREATE OR REPLACE FUNCTION public.v65_gente(p_tipo text) RETURNS integer[] LANGUAGE sql IMMUTABLE SET search_path TO '' AS $function$
  SELECT CASE p_tipo WHEN 'damas' THEN ARRAY[2,2] WHEN 'xadrez' THEN ARRAY[2,2] WHEN 'ligue4' THEN ARRAY[2,2] WHEN 'batalha' THEN ARRAY[2,2] WHEN 'velha' THEN ARRAY[2,2] WHEN 'pontinhos' THEN ARRAY[2,4] WHEN 'memoria' THEN ARRAY[2,4] WHEN 'domino' THEN ARRAY[2,4] WHEN 'cores' THEN ARRAY[2,8] WHEN 'stop' THEN ARRAY[2,12] WHEN 'gartic' THEN ARRAY[2,10] END $function$;

-- ---------- a mesa de jogo: a sala direta decide, o banco guarda o resumo para a lista, o convite e a vez ----------
CREATE OR REPLACE FUNCTION public.v71_mesa_grava(p jsonb) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE i uuid := (p->>'id')::uuid; c uuid := (p->>'c')::uuid; j uuid[]; q uuid := (p->>'criador')::uuid; t text := p->>'tipo';
BEGIN
  SELECT coalesce(pg_catalog.array_agg(x.v::uuid ORDER BY x.o), '{}') INTO j FROM pg_catalog.jsonb_array_elements_text(p->'jogadores') WITH ORDINALITY x(v, o);
  IF public.v65_gente(t) IS NULL OR NOT EXISTS (SELECT 1 FROM public.conversation_participants m WHERE m.conversation_id = c AND m.user_id = q) OR EXISTS (SELECT 1 FROM pg_catalog.unnest(j) u WHERE NOT EXISTS (SELECT 1 FROM public.conversation_participants m WHERE m.conversation_id = c AND m.user_id = u)) THEN RETURN false; END IF;
  UPDATE public.looply_partidas SET status = 'cancelada', updated_at = pg_catalog.now() WHERE conversation_id = c AND tipo = t AND id <> i AND status IN ('aberta', 'ativa');
  INSERT INTO public.looply_partidas AS g (id, conversation_id, tipo, criador, jogadores, status, opcoes, estado, segredo, vez, ultimo, versao, vencedor, placar, created_at, updated_at)
    VALUES (i, c, t, q, j, p->>'status', pg_catalog.jsonb_build_object('direto', true, 'rodada', coalesce((p->'opcoes'->>'rodada')::integer, 0), 'recusas', coalesce(p->'recusas', '[]')), '{}', '{}', (p->>'vez')::uuid, (p->>'ultimo')::uuid, coalesce((p->>'versao')::integer, 0), (p->>'vencedor')::uuid, coalesce(p->'placar', '{}') - 'velha', pg_catalog.to_timestamp((p->>'criada')::double precision / 1000), pg_catalog.now())
    ON CONFLICT (id) DO UPDATE SET criador = EXCLUDED.criador, jogadores = EXCLUDED.jogadores, status = EXCLUDED.status, opcoes = EXCLUDED.opcoes, vez = EXCLUDED.vez, ultimo = EXCLUDED.ultimo, versao = EXCLUDED.versao, vencedor = EXCLUDED.vencedor, placar = EXCLUDED.placar, created_at = EXCLUDED.created_at, updated_at = EXCLUDED.updated_at WHERE g.conversation_id = c AND g.versao <= EXCLUDED.versao;
  RETURN true;
END $function$;

-- ---------- quem pode chamar o quê ----------
REVOKE ALL ON FUNCTION public.v71_quem(uuid), public.v71_sala(uuid, integer, text), public.v71_salas(text), public.v71_entrada(), public.v71_aceita_aviso(uuid, text, boolean), public.v71_push_chat(uuid, uuid, uuid[]), public.v71_push_liga(uuid, uuid), public.v71_push_jogo(uuid, uuid, uuid[]), public.v71_push_falhou(text, jsonb), public.v71_mesa_grava(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v71_quem(uuid), public.v71_sala(uuid, integer, text), public.v71_salas(text), public.v71_entrada() TO authenticated;
GRANT EXECUTE ON FUNCTION public.v71_push_chat(uuid, uuid, uuid[]), public.v71_push_liga(uuid, uuid), public.v71_push_jogo(uuid, uuid, uuid[]), public.v71_push_falhou(text, jsonb), public.v71_mesa_grava(jsonb) TO looply_push_relay_limited;
NOTIFY pgrst, 'reload schema';

-- quem é esta conta (para os pedidos que chegam direto do aparelho)
CREATE OR REPLACE FUNCTION public.v71_push_de(p_neon uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$ SELECT l.legacy_user_id FROM looply_migration.verified_identity_links l WHERE l.neon_user_id = p_neon LIMIT 1 $function$;
REVOKE ALL ON FUNCTION public.v71_push_de(uuid) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.v71_push_de(uuid) TO looply_push_relay_limited;
-- partidas da sala direta têm o próprio aviso: saem da lista antiga para ninguém receber dois
DO $do$
DECLARE d text := pg_catalog.pg_get_functiondef('public.v63_push_atividade()'::regprocedure); a text; n integer := 0;
BEGIN
  IF pg_catalog.strpos(d, 'direto') = 0 THEN
    FOREACH a IN ARRAY ARRAY['WHERE p.status=''ativa'' AND p.vez IS DISTINCT FROM p.ultimo', 'WHERE p.status=''aberta'' AND NOT m.user_id=ANY(p.jogadores)', 'WHERE p.status=''ativa'' AND p.versao=1 AND p.ultimo IS DISTINCT FROM p.criador'] LOOP
      IF pg_catalog.strpos(d, a) > 0 THEN n := n + 1; d := pg_catalog.replace(d, a, pg_catalog.replace(a, 'WHERE ', 'WHERE NOT p.opcoes ? ''direto'' AND ')); END IF;
    END LOOP;
    IF n <> 3 THEN RAISE EXCEPTION 'lista de avisos diferente do esperado: %', n; END IF;
    EXECUTE d;
  END IF;
END $do$;
NOTIFY pgrst, 'reload schema';
