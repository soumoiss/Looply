-- v64: painel da administração ao vivo. As regras passam a seguir a conta que administra, e não mais o @ antigo. Só leitura; nada é apagado.
ALTER POLICY looply_admin_activity_only_peixinho_read ON public.looply_admin_activity_notifications USING (admin_id = public.looply_legacy_uid() AND public.v3_self_is_admin() AND admin_id = public.v60_admin_id());
ALTER POLICY looply_admin_activity_only_peixinho_update ON public.looply_admin_activity_notifications USING (admin_id = public.looply_legacy_uid() AND public.v3_self_is_admin() AND admin_id = public.v60_admin_id()) WITH CHECK (admin_id = public.looply_legacy_uid() AND public.v3_self_is_admin() AND admin_id = public.v60_admin_id());
ALTER POLICY looply_admin_letter_log_only_peixinho_read ON public.looply_admin_letter_access_log USING (public.v3_self_is_admin() AND public.looply_legacy_uid() = public.v60_admin_id());
ALTER POLICY looply_chat_reports_admin_read ON public.chat_conversation_reports USING (public.v3_self_is_admin() AND public.looply_legacy_uid() = public.v60_admin_id());

-- tudo que aconteceu, do mais novo para o mais antigo. Conversas aparecem só como número: o texto das mensagens particulares não vem para cá.
CREATE OR REPLACE FUNCTION public.v64_adm_tempo(p_antes timestamptz DEFAULT NULL, p_tipos text[] DEFAULT NULL, p_pessoa uuid DEFAULT NULL, p_limite integer DEFAULT 40) RETURNS TABLE(t text, em timestamptz, quem uuid, para uuid, alvo uuid, texto text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE a timestamptz := coalesce(p_antes, pg_catalog.now() + interval '1 minute'); n integer := least(greatest(coalesce(p_limite, 40), 1), 100); q uuid := p_pessoa;
BEGIN
  IF NOT coalesce(public.v3_self_is_admin(), false) THEN RAISE EXCEPTION 'admin_forbidden' USING ERRCODE = '42501'; END IF;
  RETURN QUERY SELECT z.* FROM (
    (SELECT 'post'::text, x.created_at, x.author_id, NULL::uuid, x.id, pg_catalog.left(x.body, 90) FROM public.posts x WHERE x.created_at < a AND (q IS NULL OR x.author_id = q) AND (p_tipos IS NULL OR 'post' = ANY (p_tipos)) ORDER BY x.created_at DESC LIMIT n)
    UNION ALL (SELECT 'agora', x.created_at, x.author_id, NULL, x.id, pg_catalog.left(CASE WHEN x.body ~ '^[{\[]' THEN '' ELSE x.body END, 90) FROM public.stories x WHERE x.created_at < a AND (q IS NULL OR x.author_id = q) AND (p_tipos IS NULL OR 'agora' = ANY (p_tipos)) ORDER BY x.created_at DESC LIMIT n)
    UNION ALL (SELECT 'carta', x.created_at, x.sender_id, x.recipient_id, x.id, x.subject FROM public.community_letters x WHERE x.created_at < a AND (q IS NULL OR q IN (x.sender_id, x.recipient_id)) AND (p_tipos IS NULL OR 'carta' = ANY (p_tipos)) ORDER BY x.created_at DESC LIMIT n)
    UNION ALL (SELECT 'leu', x.read_at, x.reader_id, l.sender_id, x.letter_id, l.subject FROM public.looply_community_letter_reads x JOIN public.community_letters l ON l.id = x.letter_id WHERE x.read_at < a AND (q IS NULL OR x.reader_id = q) AND (p_tipos IS NULL OR 'carta' = ANY (p_tipos)) ORDER BY x.read_at DESC LIMIT n)
    UNION ALL (SELECT 'comentario', x.created_at, x.author_id, p.author_id, x.post_id, pg_catalog.left(x.body, 90) FROM public.comments x JOIN public.posts p ON p.id = x.post_id WHERE x.created_at < a AND (q IS NULL OR x.author_id = q) AND (p_tipos IS NULL OR 'curtida' = ANY (p_tipos)) ORDER BY x.created_at DESC LIMIT n)
    UNION ALL (SELECT 'curtida', x.created_at, x.user_id, p.author_id, x.post_id, '' FROM public.post_likes x JOIN public.posts p ON p.id = x.post_id WHERE x.created_at < a AND (q IS NULL OR x.user_id = q) AND (p_tipos IS NULL OR 'curtida' = ANY (p_tipos)) ORDER BY x.created_at DESC LIMIT n)
    UNION ALL (SELECT 'seguiu', x.created_at, x.follower_id, x.following_id, x.following_id, '' FROM public.follows x WHERE x.created_at < a AND (q IS NULL OR x.follower_id = q) AND (p_tipos IS NULL OR 'curtida' = ANY (p_tipos)) ORDER BY x.created_at DESC LIMIT n)
    UNION ALL (SELECT 'foto', x.created_at, x.owner_id, NULL, x.id, pg_catalog.left(x.caption, 90) FROM public.community_gallery_media x WHERE x.created_at < a AND (q IS NULL OR x.owner_id = q) AND x.publication_state = 'published' AND (p_tipos IS NULL OR 'foto' = ANY (p_tipos)) ORDER BY x.created_at DESC LIMIT n)
    UNION ALL (SELECT 'musica', x.created_at, x.sender_id, x.recipient_id, x.id, pg_catalog.concat_ws(' · ', x.title, nullif(x.artist, '')) FROM public.music_dedications x WHERE x.created_at < a AND (q IS NULL OR q IN (x.sender_id, x.recipient_id)) AND (p_tipos IS NULL OR 'musica' = ANY (p_tipos)) ORDER BY x.created_at DESC LIMIT n)
    UNION ALL (SELECT 'chamada', x.created_at, x.sender_id, NULL, x.conversation_id, pg_catalog.left(pg_catalog.replace(x.body, '📞 ', ''), 60) FROM public.chat_messages x WHERE x.created_at < a AND x.body LIKE '📞 %' AND (q IS NULL OR x.sender_id = q) AND (p_tipos IS NULL OR 'chamada' = ANY (p_tipos)) ORDER BY x.created_at DESC LIMIT n)
    UNION ALL (SELECT 'jogo', x.created_at, x.invited_by, CASE WHEN x.invited_by = x.x_player THEN x.o_player ELSE x.x_player END, x.conversation_id, 'Velha' FROM public.looply_ttt_games x WHERE x.created_at < a AND (q IS NULL OR q IN (x.x_player, x.o_player)) AND (p_tipos IS NULL OR 'jogo' = ANY (p_tipos)) ORDER BY x.created_at DESC LIMIT n)
    UNION ALL (SELECT 'jogo', x.created_at, x.host_id, NULL, x.conversation_id, 'Gartic' FROM public.looply_gartic_games x WHERE x.created_at < a AND (q IS NULL OR x.host_id = q) AND (p_tipos IS NULL OR 'jogo' = ANY (p_tipos)) ORDER BY x.created_at DESC LIMIT n)
    UNION ALL (SELECT 'abriu', x.created_at, x.actor_id, NULL, x.actor_id, '' FROM public.looply_admin_activity_notifications x WHERE x.created_at < a AND x.kind = 'admin_online' AND (q IS NULL OR x.actor_id = q) AND (p_tipos IS NULL OR 'entrada' = ANY (p_tipos)) ORDER BY x.created_at DESC LIMIT n)
    UNION ALL (SELECT CASE WHEN x.outcome = 'authenticated_session' THEN 'entrou' ELSE 'recusado' END, x.created_at, (SELECT p.id FROM public.profiles p WHERE p.username = pg_catalog.lower(x.username) LIMIT 1), NULL, NULL, x.username FROM public.looply_admin_login_attempts x WHERE x.created_at < a AND (q IS NULL OR x.username = (SELECT p.username FROM public.profiles p WHERE p.id = q)) AND (p_tipos IS NULL OR 'entrada' = ANY (p_tipos)) ORDER BY x.created_at DESC LIMIT n)
    UNION ALL (SELECT 'novo', p.created_at, p.id, NULL, p.id, p.username FROM public.profiles p WHERE p.created_at < a AND (q IS NULL OR p.id = q) AND p.username NOT LIKE 'deleted\_%' AND (p_tipos IS NULL OR 'entrada' = ANY (p_tipos)) ORDER BY p.created_at DESC LIMIT n)
    UNION ALL (SELECT 'arroba', x.changed_at, x.user_id, NULL, x.user_id, x.username FROM public.username_history x WHERE x.changed_at < a AND (q IS NULL OR x.user_id = q) AND (p_tipos IS NULL OR 'entrada' = ANY (p_tipos)) ORDER BY x.changed_at DESC LIMIT n)
  ) z ORDER BY 2 DESC LIMIT n;
END $function$;

-- números de agora: hoje e ontem, as últimas 24 horas, quem está aqui e quem mais usou na semana
CREATE OR REPLACE FUNCTION public.v64_adm_agora() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE h timestamptz := pg_catalog.date_trunc('day', pg_catalog.now() AT TIME ZONE 'America/Fortaleza') AT TIME ZONE 'America/Fortaleza'; o timestamptz := h - interval '1 day'; r jsonb;
BEGIN
  IF NOT coalesce(public.v3_self_is_admin(), false) THEN RAISE EXCEPTION 'admin_forbidden' USING ERRCODE = '42501'; END IF;
  WITH ev AS (
    SELECT 'posts' k, author_id u, created_at c FROM public.posts WHERE created_at > h - interval '7 days' UNION ALL SELECT 'agora', author_id, created_at FROM public.stories WHERE created_at > h - interval '7 days'
    UNION ALL SELECT 'mensagens', sender_id, created_at FROM public.chat_messages WHERE created_at > h - interval '7 days' UNION ALL SELECT 'cartas', sender_id, created_at FROM public.community_letters WHERE created_at > h - interval '7 days'
    UNION ALL SELECT 'fotos', owner_id, created_at FROM public.community_gallery_media WHERE created_at > h - interval '7 days' UNION ALL SELECT 'curtidas', user_id, created_at FROM public.post_likes WHERE created_at > h - interval '7 days'
    UNION ALL SELECT 'comentarios', author_id, created_at FROM public.comments WHERE created_at > h - interval '7 days' UNION ALL SELECT 'musicas', sender_id, created_at FROM public.music_dedications WHERE created_at > h - interval '7 days'
    UNION ALL SELECT 'aberturas', actor_id, created_at FROM public.looply_admin_activity_notifications WHERE kind = 'admin_online' AND created_at > h - interval '7 days')
  SELECT pg_catalog.jsonb_build_object(
    'hoje', (SELECT coalesce(pg_catalog.jsonb_object_agg(k, n), '{}') FROM (SELECT k, count(*) n FROM ev WHERE c >= h GROUP BY k) x),
    'ontem', (SELECT coalesce(pg_catalog.jsonb_object_agg(k, n), '{}') FROM (SELECT k, count(*) n FROM ev WHERE c >= o AND c < h AND c < pg_catalog.now() - interval '1 day' GROUP BY k) x),
    'horas', (SELECT pg_catalog.jsonb_agg((SELECT count(*) FROM ev WHERE c > pg_catalog.now() - (g + 1) * interval '1 hour' AND c <= pg_catalog.now() - g * interval '1 hour') ORDER BY g DESC) FROM pg_catalog.generate_series(0, 23) g),
    'dias', (SELECT pg_catalog.jsonb_agg((SELECT count(*) FROM ev WHERE c >= h - g * interval '1 day' AND c < h - (g - 1) * interval '1 day') ORDER BY g DESC) FROM pg_catalog.generate_series(0, 6) g),
    'ativos', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('u', u, 'n', n) ORDER BY n DESC), '[]') FROM (SELECT u, count(*) n FROM ev WHERE u IS NOT NULL AND k <> 'aberturas' GROUP BY u ORDER BY n DESC LIMIT 8) x),
    'online', (SELECT coalesce(pg_catalog.jsonb_agg(s.user_id ORDER BY s.last_seen_at DESC), '[]') FROM public.chat_presence_sessions s WHERE s.last_seen_at > pg_catalog.now() - interval '95 seconds'),
    'vistos', (SELECT coalesce(pg_catalog.jsonb_object_agg(s.user_id, s.last_seen_at), '{}') FROM public.chat_presence_sessions s),
    'chamadas', (SELECT count(DISTINCT x.call_id) FROM public.looply_call_presence x WHERE x.seen_at > pg_catalog.now() - interval '40 seconds'),
    'avisos', pg_catalog.jsonb_build_object('android', (SELECT count(DISTINCT user_id) FROM public.android_fcm_tokens), 'web', (SELECT count(DISTINCT user_id) FROM public.push_subscriptions), 'entregues', (SELECT count(*) FROM public.android_fcm_deliveries WHERE status = 'sent' AND updated_at >= h), 'falhas', (SELECT count(*) FROM public.android_fcm_deliveries WHERE status = 'failed' AND updated_at >= h)),
    'total', pg_catalog.jsonb_build_object('pessoas', (SELECT count(*) FROM public.profiles WHERE username NOT LIKE 'deleted\_%'), 'posts', (SELECT count(*) FROM public.posts), 'mensagens', (SELECT count(*) FROM public.chat_messages), 'cartas', (SELECT count(*) FROM public.community_letters) + (SELECT count(*) FROM public.archived_cards), 'fotos', (SELECT count(*) FROM public.community_gallery_media))) INTO r;
  RETURN r;
END $function$;
REVOKE ALL ON FUNCTION public.v64_adm_tempo(timestamptz, text[], uuid, integer) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.v64_adm_tempo(timestamptz, text[], uuid, integer) TO authenticated;
REVOKE ALL ON FUNCTION public.v64_adm_agora() FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.v64_adm_agora() TO authenticated;

-- convite com código curto, de seis letras e números fáceis de ditar. Os antigos continuam valendo.
CREATE OR REPLACE FUNCTION public.v60_invite_create(p_name text DEFAULT ''::text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE actor uuid := public.looply_legacy_uid(); r public.looply_member_invites%ROWTYPE; letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; tail text; i int;
BEGIN
  IF NOT coalesce((public.v60_invites_state()->>'allowed')::boolean, false) THEN RAISE EXCEPTION 'invites_disabled' USING ERRCODE = '42501'; END IF;
  IF (SELECT count(*) FROM public.looply_member_invites x WHERE x.inviter_id = actor AND x.created_at > pg_catalog.now() - interval '1 day') >= 30 THEN RAISE EXCEPTION 'invites_limit' USING ERRCODE = '22023'; END IF;
  FOR attempt IN 1..12 LOOP
    tail := '';
    FOR i IN 1..6 LOOP tail := tail || pg_catalog.substr(letters, 1 + pg_catalog.get_byte(pg_catalog.uuid_send(gen_random_uuid()), 0) % 31, 1); END LOOP;
    BEGIN
      INSERT INTO public.looply_member_invites (code, inviter_id, name) VALUES (tail, actor, pg_catalog.left(pg_catalog.btrim(coalesce(p_name, '')), 60)) RETURNING * INTO r;
      RETURN pg_catalog.to_jsonb(r);
    EXCEPTION WHEN unique_violation THEN NULL; END;
  END LOOP;
  RAISE EXCEPTION 'invite_unavailable' USING ERRCODE = '22023';
END $function$;
