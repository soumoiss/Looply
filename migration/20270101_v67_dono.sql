-- Dono do aplicativo, presença exata, consumo, proteção das cotas gratuitas, entrada que não vence e @ livre.
CREATE TABLE IF NOT EXISTS public.looply_presenca (user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE, visto timestamptz NOT NULL, fora boolean NOT NULL DEFAULT false, aparelho text NOT NULL DEFAULT '', app boolean NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS public.looply_uso (dia date NOT NULL, user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, b bigint NOT NULL DEFAULT 0, q integer NOT NULL DEFAULT 0, cf integer NOT NULL DEFAULT 0, PRIMARY KEY (dia, user_id));
CREATE TABLE IF NOT EXISTS public.looply_uso_mes (mes date PRIMARY KEY, b bigint NOT NULL DEFAULT 0, seg bigint NOT NULL DEFAULT 0, fator numeric NOT NULL DEFAULT 1, forca smallint);
CREATE TABLE IF NOT EXISTS public.looply_uso_vivo (fatia timestamptz PRIMARY KEY);
CREATE TABLE IF NOT EXISTS public.looply_uso_chamadas (call_id uuid NOT NULL, user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, conversation_id uuid NOT NULL, modo text NOT NULL, seg integer NOT NULL DEFAULT 0, ponte bigint NOT NULL DEFAULT 0, em timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (call_id, user_id));
CREATE INDEX IF NOT EXISTS looply_uso_chamadas_em ON public.looply_uso_chamadas (em DESC);
ALTER TABLE public.looply_presenca ENABLE ROW LEVEL SECURITY; ALTER TABLE public.looply_uso ENABLE ROW LEVEL SECURITY; ALTER TABLE public.looply_uso_mes ENABLE ROW LEVEL SECURITY; ALTER TABLE public.looply_uso_vivo ENABLE ROW LEVEL SECURITY; ALTER TABLE public.looply_uso_chamadas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.looply_presenca, public.looply_uso, public.looply_uso_mes, public.looply_uso_vivo, public.looply_uso_chamadas FROM PUBLIC, anonymous, authenticated;

-- A última vez de cada pessoa, pelo que já se sabe dela.
INSERT INTO public.looply_presenca (user_id, visto, fora)
  SELECT u, max(c), true FROM (
    SELECT user_id u, last_seen_at c FROM public.chat_presence_sessions UNION ALL SELECT actor_id, created_at FROM public.looply_admin_activity_notifications WHERE kind = 'admin_online'
    UNION ALL SELECT l.legacy_user_id, s."createdAt" FROM neon_auth.session s JOIN looply_migration.verified_identity_links l ON l.neon_user_id = s."userId"
    UNION ALL SELECT sender_id, created_at FROM public.chat_messages UNION ALL SELECT author_id, created_at FROM public.posts UNION ALL SELECT user_id, created_at FROM public.post_likes UNION ALL SELECT author_id, created_at FROM public.comments UNION ALL SELECT sender_id, created_at FROM public.community_letters UNION ALL SELECT owner_id, created_at FROM public.community_gallery_media) x
  JOIN public.profiles p ON p.id = x.u WHERE c <= now() GROUP BY u ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.v67_dono() RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE eu uuid := public.looply_legacy_uid();
BEGIN IF eu IS NULL OR NOT coalesce(public.v3_self_is_admin(), false) THEN RAISE EXCEPTION 'admin_forbidden' USING ERRCODE = '42501'; END IF; RETURN eu; END $$;

-- ---------- consumo do mês e nível de economia ----------
-- Plano gratuito: 5 GB de tráfego e 100 horas de processamento por mês. Nível 0 normal, 1 e 2 economia, 3 só conversa, 4 reserva do mês, 5 só o dono.
CREATE OR REPLACE FUNCTION public.v67_consumo() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH m AS (SELECT pg_catalog.date_trunc('month', pg_catalog.now() AT TIME ZONE 'UTC')::date mes), b AS (SELECT coalesce((SELECT b FROM public.looply_uso_mes x, m WHERE x.mes = m.mes), 0) b, coalesce((SELECT seg FROM public.looply_uso_mes x, m WHERE x.mes = m.mes), 0) seg, coalesce((SELECT fator FROM public.looply_uso_mes x, m WHERE x.mes = m.mes), (SELECT fator FROM public.looply_uso_mes ORDER BY mes DESC LIMIT 1), 1) f, (SELECT forca FROM public.looply_uso_mes ORDER BY mes DESC LIMIT 1) forca),
  t AS (SELECT (b.b + b.f * coalesce((SELECT sum(u.b) FROM public.looply_uso u, m WHERE u.dia >= m.mes), 0))::bigint tr, (b.seg + 75 * (SELECT count(*) FROM public.looply_uso_vivo v, m WHERE v.fatia >= m.mes))::bigint se, b.forca FROM b),
  p AS (SELECT t.*, greatest(t.tr / 5368709120.0, t.se / 360000.0) u FROM t)
  SELECT pg_catalog.jsonb_build_object('tr', tr, 'seg', se, 'forca', forca, 'nivel', coalesce(forca, CASE WHEN u >= .96 THEN 4 WHEN u >= .9 THEN 3 WHEN u >= .78 THEN 2 WHEN u >= .6 THEN 1 ELSE 0 END)) FROM p;
$$;

-- Cada aparelho diz que está aqui e quanto baixou desde a última vez.
CREATE OR REPLACE FUNCTION public.v67_aqui(p_b bigint DEFAULT 0, p_q integer DEFAULT 0, p_cf integer DEFAULT 0, p_ap text DEFAULT '', p_app boolean DEFAULT false, p_fora boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE eu uuid := public.looply_legacy_uid(); ap text := pg_catalog.left(pg_catalog.regexp_replace(coalesce(p_ap, ''), '[^[:alnum:] ._+()-]', '', 'g'), 40); c jsonb; n integer;
BEGIN
  IF eu IS NULL THEN RETURN pg_catalog.jsonb_build_object('nivel', 0); END IF;
  INSERT INTO public.looply_presenca AS x (user_id, visto, fora, aparelho, app) VALUES (eu, pg_catalog.now(), coalesce(p_fora, false), ap, coalesce(p_app, false))
    ON CONFLICT (user_id) DO UPDATE SET visto = EXCLUDED.visto, fora = EXCLUDED.fora, aparelho = CASE WHEN EXCLUDED.aparelho = '' THEN x.aparelho ELSE EXCLUDED.aparelho END, app = CASE WHEN EXCLUDED.aparelho = '' THEN x.app ELSE EXCLUDED.app END;
  INSERT INTO public.chat_presence_sessions (user_id, last_seen_at) VALUES (eu, pg_catalog.now() - CASE WHEN coalesce(p_fora, false) THEN interval '90 seconds' ELSE interval '0' END)
    ON CONFLICT (user_id) DO UPDATE SET last_seen_at = EXCLUDED.last_seen_at;
  INSERT INTO public.looply_uso_vivo (fatia) VALUES (pg_catalog.date_bin('5 minutes', pg_catalog.now(), '2027-01-01Z')) ON CONFLICT DO NOTHING;
  IF coalesce(p_b, 0) > 0 OR coalesce(p_cf, 0) > 0 THEN
    INSERT INTO public.looply_uso AS u (dia, user_id, b, q, cf) VALUES ((pg_catalog.now() AT TIME ZONE 'UTC')::date, eu, least(greatest(coalesce(p_b, 0), 0), 200000000), least(greatest(coalesce(p_q, 0), 0), 5000), least(greatest(coalesce(p_cf, 0), 0), 5000))
      ON CONFLICT (dia, user_id) DO UPDATE SET b = u.b + EXCLUDED.b, q = u.q + EXCLUDED.q, cf = u.cf + EXCLUDED.cf;
  END IF;
  c := public.v67_consumo(); n := (c->>'nivel')::integer;
  IF n > 0 AND coalesce(public.v3_self_is_admin(), false) THEN n := 0; END IF;
  RETURN pg_catalog.jsonb_build_object('nivel', n);
END $$;

-- ---------- painel do dono ----------
CREATE OR REPLACE FUNCTION public.v67_adm_presenca() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
BEGIN PERFORM public.v67_dono();
  RETURN (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('u', p.id, 'on', NOT coalesce(x.fora, true) AND x.visto > pg_catalog.now() - interval '100 seconds', 'visto', x.visto, 'ap', coalesce(x.aparelho, ''), 'app', coalesce(x.app, false)) ORDER BY (NOT coalesce(x.fora, true) AND x.visto > pg_catalog.now() - interval '100 seconds') DESC, x.visto DESC NULLS LAST), '[]')
    FROM public.profiles p LEFT JOIN public.looply_presenca x ON x.user_id = p.id WHERE p.username NOT LIKE 'deleted\_%');
END $$;

CREATE OR REPLACE FUNCTION public.v67_chamada(p_conv uuid, p_call uuid, p_modo text, p_seg integer, p_ponte bigint DEFAULT 0) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE eu uuid := public.looply_legacy_uid();
BEGIN
  IF eu IS NULL OR p_call IS NULL OR NOT EXISTS (SELECT 1 FROM public.conversation_participants WHERE conversation_id = p_conv AND user_id = eu) THEN RETURN false; END IF;
  INSERT INTO public.looply_uso_chamadas AS u (call_id, user_id, conversation_id, modo, seg, ponte) VALUES (p_call, eu, p_conv, CASE WHEN p_modo = 'video' THEN 'video' ELSE 'audio' END, least(greatest(coalesce(p_seg, 0), 0), 86400), greatest(coalesce(p_ponte, 0), 0))
    ON CONFLICT (call_id, user_id) DO UPDATE SET seg = greatest(u.seg, EXCLUDED.seg), ponte = greatest(u.ponte, EXCLUDED.ponte), modo = CASE WHEN 'video' IN (u.modo, EXCLUDED.modo) THEN 'video' ELSE 'audio' END;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.v67_adm_uso() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE h timestamptz := pg_catalog.date_trunc('day', pg_catalog.now() AT TIME ZONE 'America/Fortaleza') AT TIME ZONE 'America/Fortaleza'; m timestamptz := pg_catalog.date_trunc('month', pg_catalog.now() AT TIME ZONE 'America/Fortaleza') AT TIME ZONE 'America/Fortaleza'; d date := (pg_catalog.now() AT TIME ZONE 'UTC')::date;
BEGIN PERFORM public.v67_dono();
  RETURN public.v67_consumo() || (WITH c AS (SELECT call_id, max(seg) seg, max(modo) modo, min(em) em, sum(ponte) ponte, count(*) n FROM public.looply_uso_chamadas WHERE em > pg_catalog.now() - interval '400 days' GROUP BY call_id)
    SELECT pg_catalog.jsonb_build_object(
    'banco', pg_catalog.pg_database_size(pg_catalog.current_database()),
    'arq', (SELECT coalesce(sum(byte_size), 0) FROM (SELECT byte_size FROM public.post_media UNION ALL SELECT byte_size FROM public.story_media UNION ALL SELECT byte_size FROM public.comment_media UNION ALL SELECT byte_size FROM public.chat_media UNION ALL SELECT byte_size FROM public.community_gallery_media UNION ALL SELECT byte_size FROM public.archive_media UNION ALL SELECT byte_size FROM public.sticker_catalog) a),
    'cf', (SELECT coalesce(sum(cf), 0) FROM public.looply_uso WHERE dia = d),
    'dias', (SELECT pg_catalog.jsonb_agg((SELECT coalesce(sum(u.b), 0) FROM public.looply_uso u WHERE u.dia = d - g) ORDER BY g DESC) FROM pg_catalog.generate_series(0, 13) g),
    'quem', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('u', user_id, 'b', b) ORDER BY b DESC), '[]') FROM (SELECT user_id, sum(b) b FROM public.looply_uso WHERE dia >= pg_catalog.date_trunc('month', d)::date GROUP BY 1 ORDER BY 2 DESC LIMIT 6) q),
    'hoje', (SELECT pg_catalog.jsonb_build_object('n', count(*), 'voz', coalesce(sum(seg) FILTER (WHERE modo = 'audio'), 0), 'video', coalesce(sum(seg) FILTER (WHERE modo = 'video'), 0), 'ponte', coalesce(sum(ponte), 0)) FROM c WHERE em >= h),
    'mes', (SELECT pg_catalog.jsonb_build_object('n', count(*), 'voz', coalesce(sum(seg) FILTER (WHERE modo = 'audio'), 0), 'video', coalesce(sum(seg) FILTER (WHERE modo = 'video'), 0), 'ponte', coalesce(sum(ponte), 0)) FROM c WHERE em >= m),
    'total', (SELECT pg_catalog.jsonb_build_object('n', count(*), 'seg', coalesce(sum(seg), 0)) FROM c),
    'pessoas', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('u', user_id, 'n', n, 'seg', seg) ORDER BY seg DESC), '[]') FROM (SELECT user_id, count(*) n, sum(seg) seg FROM public.looply_uso_chamadas WHERE em >= m GROUP BY 1 ORDER BY 3 DESC LIMIT 12) q),
    'ult', (SELECT coalesce(pg_catalog.jsonb_agg(z ORDER BY z.em DESC), '[]') FROM (SELECT c.call_id id, c.modo, c.seg, c.em, (SELECT pg_catalog.jsonb_agg(u.user_id ORDER BY u.em) FROM public.looply_uso_chamadas u WHERE u.call_id = c.call_id) us FROM c ORDER BY c.em DESC LIMIT 20) z)));
END $$;

-- O dono pode reservar o aplicativo para si ou voltar ao automático.
CREATE OR REPLACE FUNCTION public.v67_adm_reserva(p_nivel integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE k date := pg_catalog.date_trunc('month', pg_catalog.now() AT TIME ZONE 'UTC')::date;
BEGIN PERFORM public.v67_dono();
  INSERT INTO public.looply_uso_mes (mes, fator, forca) VALUES (k, coalesce((SELECT fator FROM public.looply_uso_mes ORDER BY mes DESC LIMIT 1), 1), CASE WHEN p_nivel BETWEEN 0 AND 5 THEN p_nivel END)
    ON CONFLICT (mes) DO UPDATE SET forca = EXCLUDED.forca;
  RETURN public.v67_consumo();
END $$;

-- ---------- entrada que não vence no aplicativo do celular ----------
CREATE OR REPLACE FUNCTION public.v67_lembra() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE conta uuid;
BEGIN
  SELECT l.neon_user_id INTO conta FROM looply_migration.verified_identity_links l WHERE l.legacy_user_id = public.looply_legacy_uid(); IF conta IS NULL THEN RETURN false; END IF;
  UPDATE neon_auth.session SET "expiresAt" = pg_catalog.now() + interval '400 days' WHERE "userId" = conta AND "userAgent" LIKE '%Looply/%' AND "expiresAt" > pg_catalog.now() AND "expiresAt" < pg_catalog.now() + interval '370 days';
  RETURN true;
END $$;

-- ---------- excluir qualquer conta, sem pedir nada ----------
CREATE OR REPLACE FUNCTION public.v67_adm_apaga(p_user uuid, p_tudo boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE eu uuid := public.v67_dono(); conta uuid; nome text; diretas uuid[]; foto text;
BEGIN
  IF eu IS DISTINCT FROM public.v60_admin_id() THEN RAISE EXCEPTION 'peixinho_required' USING ERRCODE = '42501'; END IF;
  IF p_user = eu THEN RAISE EXCEPTION 'cannot_change_own_access' USING ERRCODE = '42501'; END IF;
  SELECT username, avatar_path INTO nome, foto FROM public.profiles WHERE id = p_user FOR UPDATE; IF NOT FOUND THEN RETURN pg_catalog.jsonb_build_object('deleted', true); END IF;
  SELECT l.neon_user_id INTO conta FROM looply_migration.verified_identity_links l WHERE l.legacy_user_id = p_user;
  DELETE FROM neon_auth.session WHERE "userId" = conta; DELETE FROM public.android_fcm_tokens WHERE user_id = p_user; DELETE FROM public.push_subscriptions WHERE user_id = p_user;
  DELETE FROM public.chat_presence_sessions WHERE user_id = p_user; DELETE FROM public.looply_presenca WHERE user_id = p_user;
  DELETE FROM looply_migration.verified_identity_links WHERE legacy_user_id = p_user; DELETE FROM neon_auth."user" WHERE id = conta; DELETE FROM public.username_history WHERE user_id = p_user;
  IF NOT coalesce(p_tudo, false) THEN
    PERFORM pg_catalog.set_config('looply.username_change', p_user::text, true);
    UPDATE public.profiles SET username = 'deleted_' || pg_catalog.left(pg_catalog.md5(p_user::text), 20), display_name = 'Conta excluída', bio = '', avatar_path = NULL, playlist_url = NULL, profile_visibility = 'private', updated_at = pg_catalog.now() WHERE id = p_user;
    PERFORM pg_catalog.set_config('looply.username_change', '', true);
    UPDATE looply_migration.auth_user_inventory SET email = NULL, email_confirmed = false, target_user_id = NULL WHERE source_user_id = p_user;
  ELSE
    SELECT coalesce(pg_catalog.array_agg(c.id), '{}') INTO diretas FROM public.conversations c JOIN public.conversation_participants k ON k.conversation_id = c.id AND k.user_id = p_user
      WHERE c.kind <> 'group' OR NOT EXISTS (SELECT 1 FROM public.conversation_participants o WHERE o.conversation_id = c.id AND o.user_id <> p_user);
    -- grupos continuam com quem ficou
    UPDATE public.conversations c SET created_by = coalesce((SELECT o.user_id FROM public.conversation_participants o WHERE o.conversation_id = c.id AND o.user_id <> p_user ORDER BY o.joined_at LIMIT 1), eu) WHERE c.created_by = p_user AND c.id <> ALL (diretas);
    UPDATE public.conversations SET admin_archived_by = NULL WHERE admin_archived_by = p_user;
    DELETE FROM public.chat_scheduled_messages WHERE requester_id = p_user OR conversation_id = ANY (diretas);
    UPDATE public.chat_ultra_room_expiry SET updated_by = NULL WHERE updated_by = p_user;
    DELETE FROM public.group_covers WHERE updated_by = p_user OR storage_path IN (SELECT storage_path FROM public.chat_media WHERE created_by = p_user);
    DELETE FROM public.chat_sticker_messages WHERE sender_id = p_user;
    UPDATE public.sticker_catalog s SET owner_id = eu WHERE s.owner_id = p_user AND (s.is_shared OR EXISTS (SELECT 1 FROM public.chat_sticker_messages x WHERE x.sticker_id = s.id));
    DELETE FROM public.looply_sent_letter_hidden WHERE sender_id = p_user;
    UPDATE public.looply_ttt_games SET previous_game_id = NULL WHERE previous_game_id IN (SELECT id FROM public.looply_ttt_games WHERE p_user IN (x_player, o_player, invited_by) OR conversation_id = ANY (diretas));
    DELETE FROM public.looply_ttt_games WHERE p_user IN (x_player, o_player, invited_by);
    DELETE FROM public.looply_gartic_games WHERE host_id = p_user; UPDATE public.looply_gartic_games SET drawer_id = NULL WHERE drawer_id = p_user; UPDATE public.looply_gartic_games SET winner_id = NULL WHERE winner_id = p_user;
    DELETE FROM public.looply_gartic_chat WHERE user_id = p_user; DELETE FROM public.looply_gartic_guesses WHERE user_id = p_user; DELETE FROM public.looply_gartic_strokes WHERE user_id = p_user; DELETE FROM public.looply_gartic_invites WHERE p_user IN (user_id, invited_by); DELETE FROM public.looply_gartic_players WHERE user_id = p_user;
    UPDATE public.gallery_media_adjustments SET updated_by = eu WHERE updated_by = p_user; UPDATE public.gallery_media_people SET created_by = eu WHERE created_by = p_user;
    UPDATE public.global_announcements SET created_by = eu WHERE created_by = p_user; UPDATE public.looply_content_moderation SET moderated_by = eu WHERE moderated_by = p_user;
    DELETE FROM public.looply_admin_audit_events WHERE actor_id = p_user; DELETE FROM public.looply_admin_push_messages WHERE p_user IN (created_by, target_user_id); DELETE FROM public.looply_admin_vip_members WHERE user_id = p_user;
    UPDATE public.looply_admin_vip_members SET updated_by = NULL WHERE updated_by = p_user; UPDATE public.looply_admin_feature_flags SET updated_by = NULL WHERE updated_by = p_user; UPDATE public.looply_admin_ip_blocks SET created_by = NULL WHERE created_by = p_user; UPDATE public.looply_admin_word_filter SET created_by = eu WHERE created_by = p_user;
    DELETE FROM looply_private.archived_card_recovery_history WHERE card_id IN (SELECT id FROM public.archived_cards WHERE recipient_id = p_user); DELETE FROM looply_private.archived_card_recovery_integrity WHERE card_id IN (SELECT id FROM public.archived_cards WHERE recipient_id = p_user);
    DELETE FROM public.conversations WHERE id = ANY (diretas);
    DELETE FROM public.profiles WHERE id = p_user; DELETE FROM looply_auth_compat.legacy_principals WHERE id = p_user; DELETE FROM looply_migration.auth_user_inventory WHERE source_user_id = p_user;
    IF EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user) THEN RAISE EXCEPTION 'account_deletion_not_confirmed'; END IF;
  END IF;
  INSERT INTO public.looply_admin_audit_events (actor_id, action, resource_type, resource_id, purpose, metadata) VALUES (eu, 'user_delete_permanently', 'profiles', p_user, 'Exclusão pelo dono do aplicativo', pg_catalog.jsonb_build_object('username', nome, 'tudo', coalesce(p_tudo, false)));
  RETURN pg_catalog.jsonb_build_object('deleted', true, 'tudo', coalesce(p_tudo, false), 'foto', foto);
END $$;

-- ---------- @ livre: cada pessoa troca quando quiser ----------
CREATE OR REPLACE FUNCTION public.v60_change_username(p_username text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE actor uuid := public.looply_legacy_uid(); n text := public.v60_clean_username(p_username); me public.profiles%ROWTYPE; account uuid; mail text;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'login_required' USING ERRCODE = '42501'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('username:' || n, 60));
  SELECT * INTO me FROM public.profiles WHERE id = actor FOR UPDATE;
  IF n !~ '^[a-z0-9_]{3,20}$' OR n LIKE 'deleted\_%' THEN RAISE EXCEPTION 'username_invalid' USING ERRCODE = '22023'; END IF;
  IF n = me.username THEN RETURN pg_catalog.jsonb_build_object('username', n); END IF;
  IF public.v60_username_taken(n, actor) THEN RAISE EXCEPTION 'username_taken' USING ERRCODE = '23505'; END IF;
  INSERT INTO public.username_history (user_id, username) VALUES (actor, me.username);
  PERFORM pg_catalog.set_config('looply.username_change', actor::text, true);
  UPDATE public.profiles SET username = n, username_changed_at = pg_catalog.now(), updated_at = pg_catalog.now() WHERE id = actor;
  PERFORM pg_catalog.set_config('looply.username_change', '', true);
  SELECT u.id, u.email INTO account, mail FROM looply_migration.verified_identity_links l JOIN neon_auth."user" u ON u.id = l.neon_user_id WHERE l.legacy_user_id = actor;
  IF mail ILIKE '%@loooply.app' THEN
    UPDATE neon_auth."user" SET email = n || '@loooply.app', "updatedAt" = pg_catalog.now() WHERE id = account;
    UPDATE looply_migration.auth_user_inventory SET email = n || '@loooply.app' WHERE source_user_id = actor AND pg_catalog.lower(email) = pg_catalog.lower(mail);
  END IF;
  RETURN pg_catalog.jsonb_build_object('username', n);
END $$;
CREATE OR REPLACE FUNCTION public.v60_username_state() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$ SELECT pg_catalog.jsonb_build_object('username', p.username, 'can_change', true, 'next_at', NULL) FROM public.profiles p WHERE p.id = public.looply_legacy_uid(); $$;

-- online e última vez do painel passam a vir da presença exata
DO $do$ DECLARE f text; g text; BEGIN
  f := pg_catalog.pg_get_functiondef('public.v64_adm_agora()'::regprocedure);
  g := pg_catalog.regexp_replace(f, 'FROM public\.chat_presence_sessions s WHERE s\.last_seen_at > pg_catalog\.now\(\) - interval ''95 seconds''', 'FROM (SELECT user_id, visto last_seen_at FROM public.looply_presenca WHERE NOT fora) s WHERE s.last_seen_at > pg_catalog.now() - interval ''100 seconds''');
  g := pg_catalog.regexp_replace(g, 'FROM public\.chat_presence_sessions s\)', 'FROM (SELECT user_id, visto last_seen_at FROM public.looply_presenca) s)');
  IF f = g AND pg_catalog.strpos(f, 'looply_presenca') = 0 OR pg_catalog.strpos(g, 'chat_presence_sessions') > 0 THEN RAISE EXCEPTION 'painel diferente'; END IF; EXECUTE g;
END $do$;

-- arquivos de quem foi excluído: o aparelho do dono pede a lista e apaga do armazenamento; só o que já não tem dono nenhum
CREATE OR REPLACE FUNCTION public.v67_adm_lixo(p_feitos bigint[] DEFAULT '{}') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN PERFORM public.v67_dono();
  UPDATE looply_private.storage_gc_jobs SET state = 'done', completed_at = pg_catalog.now(), locked_until = NULL WHERE id = ANY (p_feitos) AND state IN ('pending', 'processing');
  RETURN (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', j.id, 'b', j.bucket, 'p', j.object_key)), '[]') FROM (SELECT id, bucket, object_key FROM looply_private.storage_gc_jobs WHERE state = 'pending' AND bucket IN ('looply-gallery', 'looply-media') AND NOT id = ANY (p_feitos) AND looply_private.gc_reference_count(bucket, object_key) = 0 ORDER BY id LIMIT 40) j);
END $$;
CREATE OR REPLACE FUNCTION public.v7_gallery_storage_delete_allowed(p_bucket text, p_path text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 SELECT CASE
 WHEN COALESCE(public.v3_self_is_admin(),false) AND EXISTS(SELECT 1 FROM looply_private.storage_gc_jobs j WHERE j.bucket=p_bucket AND j.object_key=p_path AND j.state='pending') AND looply_private.gc_reference_count(p_bucket,p_path)=0 THEN true
 WHEN p_bucket='looply-gallery' THEN EXISTS(
   SELECT 1 FROM public.community_gallery_media m WHERE m.storage_path=p_path
     AND (m.owner_id=public.looply_legacy_uid() OR COALESCE(public.v3_self_is_admin(),false)))
 WHEN p_bucket='looply-media' THEN COALESCE(public.v3_self_is_admin(),false)
   AND EXISTS(SELECT 1 FROM public.archive_media a WHERE a.storage_path=p_path)
 ELSE false END;
$$;

REVOKE ALL ON FUNCTION public.v67_dono(), public.v67_consumo() FROM PUBLIC, anonymous, authenticated;
REVOKE ALL ON FUNCTION public.v67_aqui(bigint, integer, integer, text, boolean, boolean), public.v67_adm_presenca(), public.v67_chamada(uuid, uuid, text, integer, bigint), public.v67_adm_uso(), public.v67_adm_reserva(integer), public.v67_lembra(), public.v67_adm_apaga(uuid, boolean), public.v67_adm_lixo(bigint[]) FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.v67_aqui(bigint, integer, integer, text, boolean, boolean), public.v67_adm_presenca(), public.v67_chamada(uuid, uuid, text, integer, bigint), public.v67_adm_uso(), public.v67_adm_reserva(integer), public.v67_lembra(), public.v67_adm_apaga(uuid, boolean), public.v67_adm_lixo(bigint[]) TO authenticated;
NOTIFY pgrst, 'reload schema';
