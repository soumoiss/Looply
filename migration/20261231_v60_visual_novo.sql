-- Looply v60: funções do visual novo. Só acrescenta; não apaga nem altera dados existentes.
-- Pode ser executado mais de uma vez.

-- ---------- 1. Arquivos: mais formatos e vários arquivos por Why Now ----------
ALTER TABLE public.stories DROP CONSTRAINT IF EXISTS stories_body_length;
ALTER TABLE public.stories ADD CONSTRAINT stories_body_length CHECK (body IS NULL OR char_length(body) <= 6000);

ALTER TABLE public.story_media DROP CONSTRAINT IF EXISTS story_media_story_id_key;
ALTER TABLE public.story_media DROP CONSTRAINT IF EXISTS story_media_kind_check;
ALTER TABLE public.story_media DROP CONSTRAINT IF EXISTS story_media_kind_matches_mime;
ALTER TABLE public.story_media DROP CONSTRAINT IF EXISTS story_media_mime_type_check;
ALTER TABLE public.story_media DROP CONSTRAINT IF EXISTS story_media_path_matches_story;
ALTER TABLE public.story_media DROP CONSTRAINT IF EXISTS story_media_v60;
ALTER TABLE public.story_media ADD CONSTRAINT story_media_v60 CHECK (
  storage_path ~ ('^stories/' || story_id::text || '/((cena|musica|sobre|item)-)?[a-f0-9-]{36}\.[a-z0-9]{2,5}$')
  AND ((kind = 'image' AND mime_type LIKE 'image/%') OR (kind = 'video' AND mime_type LIKE 'video/%')
    OR (kind = 'audio' AND mime_type LIKE 'audio/%') OR (kind = 'sticker' AND mime_type LIKE 'image/%')
    OR (kind = 'scene' AND mime_type = 'application/json')));
CREATE INDEX IF NOT EXISTS story_media_story_v60_idx ON public.story_media (story_id, created_at);

ALTER TABLE public.post_media DROP CONSTRAINT IF EXISTS post_media_mime_type_check;
ALTER TABLE public.post_media DROP CONSTRAINT IF EXISTS post_media_path_matches_post;
ALTER TABLE public.post_media DROP CONSTRAINT IF EXISTS post_media_v60;
ALTER TABLE public.post_media ADD CONSTRAINT post_media_v60 CHECK (
  mime_type ~ '^(image/(jpeg|png|webp|gif)|video/(mp4|webm|quicktime))$'
  AND storage_path ~ ('^posts/' || post_id::text || '/[a-f0-9-]{36}\.(jpg|jpeg|png|webp|gif|mp4|webm|mov)$'));

ALTER TABLE public.comment_media DROP CONSTRAINT IF EXISTS comment_media_mime_type_check;
ALTER TABLE public.comment_media DROP CONSTRAINT IF EXISTS comment_media_path_matches_comment;
ALTER TABLE public.comment_media DROP CONSTRAINT IF EXISTS comment_media_v60;
ALTER TABLE public.comment_media ADD CONSTRAINT comment_media_v60 CHECK (
  mime_type ~ '^(image/(jpeg|png|webp|gif)|video/(mp4|webm|quicktime))$'
  AND storage_path ~ ('^comments/' || post_id::text || '/' || comment_id::text || '/(fig-)?[a-f0-9-]{36}\.(jpg|jpeg|png|webp|gif|mp4|webm|mov)$'));

ALTER TABLE public.chat_media DROP CONSTRAINT IF EXISTS chat_media_mime_type_check;
ALTER TABLE public.chat_media DROP CONSTRAINT IF EXISTS chat_media_path_matches_message;
ALTER TABLE public.chat_media DROP CONSTRAINT IF EXISTS chat_media_v60;
ALTER TABLE public.chat_media ADD CONSTRAINT chat_media_v60 CHECK (
  mime_type ~ '^[a-z]+/[a-z0-9.+-]{1,100}$'
  AND storage_path ~ ('^conversations/' || conversation_id::text || '/' || message_id::text || '/[a-f0-9-]{36}\.[a-z0-9]{1,10}$'));

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sticker_catalog_exactly_one_asset_v11' AND conrelid = 'public.sticker_catalog'::regclass) THEN
    ALTER TABLE public.sticker_catalog DROP CONSTRAINT sticker_catalog_exactly_one_asset_v11;
    ALTER TABLE public.sticker_catalog ADD CONSTRAINT sticker_catalog_exactly_one_asset_v60 CHECK (
      (asset_path IS NOT NULL AND storage_path IS NULL AND owner_id IS NULL)
      OR (asset_path IS NULL AND storage_path IS NOT NULL AND owner_id IS NOT NULL AND byte_size BETWEEN 1 AND 1048576
        AND storage_path ~ ('^stickers/' || owner_id::text || '/[a-f0-9-]{36}[.](webp|png|gif)$')));
  END IF;
END $$;
ALTER POLICY looply_v11_sticker_catalog_upload ON public.sticker_catalog WITH CHECK (
  owner_id = public.looply_legacy_uid() AND asset_path IS NULL AND is_active
  AND (NOT is_shared OR COALESCE(public.v3_self_is_admin(), false)) AND slug LIKE 'u-%'
  AND storage_path ~ ('^stickers/' || owner_id::text || '/[a-f0-9-]{36}[.](webp|png|gif)$') AND byte_size BETWEEN 1 AND 1048576);
DROP POLICY IF EXISTS looply_v60_sticker_owner_delete ON public.sticker_catalog;
CREATE POLICY looply_v60_sticker_owner_delete ON public.sticker_catalog FOR DELETE TO authenticated
  USING (owner_id = (SELECT public.looply_legacy_uid()) OR (SELECT COALESCE(public.v3_self_is_admin(), false)));
GRANT DELETE ON public.sticker_catalog TO authenticated;
DROP POLICY IF EXISTS looply_v60_sticker_admin_update ON public.sticker_catalog;
CREATE POLICY looply_v60_sticker_admin_update ON public.sticker_catalog FOR UPDATE TO authenticated
  USING ((SELECT COALESCE(public.v3_self_is_admin(), false))) WITH CHECK ((SELECT COALESCE(public.v3_self_is_admin(), false)));
GRANT UPDATE (is_active, is_shared, title) ON public.sticker_catalog TO authenticated;

ALTER TABLE public.chat_message_reactions DROP CONSTRAINT IF EXISTS chat_message_reactions_emoji_check;
ALTER TABLE public.chat_message_reactions DROP CONSTRAINT IF EXISTS chat_message_reactions_emoji_v60;
ALTER TABLE public.chat_message_reactions ADD CONSTRAINT chat_message_reactions_emoji_v60 CHECK (char_length(emoji) BETWEEN 1 AND 16 AND emoji !~ '[<>&"[:space:][:cntrl:]]');
ALTER TABLE public.chat_ultra_preferences DROP CONSTRAINT IF EXISTS chat_ultra_preferences_wallpaper_check;
ALTER TABLE public.chat_ultra_preferences DROP CONSTRAINT IF EXISTS chat_ultra_preferences_wallpaper_v60;
ALTER TABLE public.chat_ultra_preferences ADD CONSTRAINT chat_ultra_preferences_wallpaper_v60 CHECK (wallpaper ~ '^#?[a-zA-Z0-9_-]{0,24}$');
ALTER TABLE public.chat_ultra_preferences DROP CONSTRAINT IF EXISTS chat_ultra_wallpaper_path_scoped;
ALTER TABLE public.chat_ultra_preferences DROP CONSTRAINT IF EXISTS chat_ultra_wallpaper_path_v60;
ALTER TABLE public.chat_ultra_preferences ADD CONSTRAINT chat_ultra_wallpaper_path_v60 CHECK (wallpaper_path IS NULL
  OR wallpaper_path ~ ('^chat-wallpapers/' || user_id::text || '/' || conversation_id::text || '/[0-9a-f-]{36}\.(webp|jpg)$'));
-- Músicas do catálogo vêm de endereços próprios dos serviços; continuam aceitos só endereços https.
ALTER TABLE public.music_library DROP CONSTRAINT IF EXISTS music_library_url_allowed;
ALTER TABLE public.music_library DROP CONSTRAINT IF EXISTS music_library_url_v60;
ALTER TABLE public.music_library ADD CONSTRAINT music_library_url_v60 CHECK (char_length(listen_url) <= 1000 AND (listen_url = '' OR listen_url ~ '^https://[^[:space:]<>"]+$'));
ALTER TABLE public.music_dedications DROP CONSTRAINT IF EXISTS music_dedications_allowed_link;
ALTER TABLE public.music_dedications DROP CONSTRAINT IF EXISTS music_dedications_link_v60;
ALTER TABLE public.music_dedications ADD CONSTRAINT music_dedications_link_v60 CHECK (listen_url = '' OR listen_url ~ '^https://[^[:space:]<>"]+$');
ALTER TABLE public.gallery_media_adjustments DROP CONSTRAINT IF EXISTS gallery_media_adjustments_position_x_check;
ALTER TABLE public.gallery_media_adjustments DROP CONSTRAINT IF EXISTS gallery_media_adjustments_position_y_check;
ALTER TABLE public.gallery_media_adjustments DROP CONSTRAINT IF EXISTS gallery_media_adjustments_zoom_check;
ALTER TABLE public.gallery_media_adjustments DROP CONSTRAINT IF EXISTS gallery_media_adjustments_filter_check;
ALTER TABLE public.gallery_media_adjustments DROP CONSTRAINT IF EXISTS gallery_media_adjustments_v60;
ALTER TABLE public.gallery_media_adjustments ADD CONSTRAINT gallery_media_adjustments_v60 CHECK (position_x BETWEEN -100 AND 100 AND position_y BETWEEN -100 AND 100 AND zoom BETWEEN 1 AND 6 AND char_length(filter) <= 160 AND filter ~ '^[a-z0-9(). -]*$');
ALTER TABLE public.chat_conversation_reports DROP CONSTRAINT IF EXISTS chat_conversation_reports_reason_check;
ALTER TABLE public.chat_conversation_reports DROP CONSTRAINT IF EXISTS chat_conversation_reports_reason_v60;
ALTER TABLE public.chat_conversation_reports ADD CONSTRAINT chat_conversation_reports_reason_v60 CHECK (char_length(reason) BETWEEN 1 AND 1000);
ALTER TABLE public.looply_letter_ui_state DROP CONSTRAINT IF EXISTS looply_letter_ui_state_reaction_check;
ALTER TABLE public.looply_letter_ui_state DROP CONSTRAINT IF EXISTS looply_letter_ui_state_reaction_v60;
ALTER TABLE public.looply_letter_ui_state ADD CONSTRAINT looply_letter_ui_state_reaction_v60 CHECK (reaction IS NULL OR (char_length(reaction) BETWEEN 1 AND 16 AND reaction !~ '[<>&"[:space:][:cntrl:]]'));

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_kind_check;
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_kind_v60;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_kind_v60 CHECK (kind ~ '^[a-z_]{2,40}$');

-- ---------- 2. Why Now: enquete, arquivo pessoal ----------
CREATE TABLE IF NOT EXISTS public.story_votes (
  story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  opcao smallint NOT NULL CHECK (opcao BETWEEN 0 AND 9),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, user_id));
ALTER TABLE public.story_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.story_votes FROM PUBLIC, anonymous;
GRANT SELECT, INSERT ON public.story_votes TO authenticated;
DROP POLICY IF EXISTS looply_v60_story_votes_read ON public.story_votes;
CREATE POLICY looply_v60_story_votes_read ON public.story_votes FOR SELECT TO authenticated
  USING (public.v3_can_view_story(story_id) OR EXISTS (SELECT 1 FROM public.stories s WHERE s.id = story_id AND s.author_id = (SELECT public.looply_legacy_uid())));
DROP POLICY IF EXISTS looply_v60_story_votes_insert ON public.story_votes;
CREATE POLICY looply_v60_story_votes_insert ON public.story_votes FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT public.looply_legacy_uid()) AND public.v3_can_view_story(story_id));
-- Quem publicou continua vendo os próprios momentos depois das 24 horas.
DROP POLICY IF EXISTS looply_v60_story_own_read ON public.stories;
CREATE POLICY looply_v60_story_own_read ON public.stories FOR SELECT TO authenticated USING (author_id = (SELECT public.looply_legacy_uid()));
DROP POLICY IF EXISTS looply_v60_story_media_own_read ON public.story_media;
CREATE POLICY looply_v60_story_media_own_read ON public.story_media FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.stories s WHERE s.id = story_media.story_id AND s.author_id = (SELECT public.looply_legacy_uid())));

-- ---------- 3. Galeria: dono vê e escolhe quem pode ver; quem foi marcado pode sair ----------
DROP POLICY IF EXISTS looply_v60_gallery_viewer_owner_read ON public.gallery_media_viewers;
CREATE OR REPLACE FUNCTION public.v60_owns_gallery_media(p_media_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT EXISTS (SELECT 1 FROM public.community_gallery_media m WHERE m.id = p_media_id AND m.owner_id = public.looply_legacy_uid());
$function$;
REVOKE ALL ON FUNCTION public.v60_owns_gallery_media(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_owns_gallery_media(uuid) TO authenticated;
CREATE POLICY looply_v60_gallery_viewer_owner_read ON public.gallery_media_viewers FOR SELECT TO authenticated USING (public.v60_owns_gallery_media(media_id));
DROP POLICY IF EXISTS looply_v60_gallery_person_leaves ON public.gallery_media_people;
CREATE POLICY looply_v60_gallery_person_leaves ON public.gallery_media_people FOR DELETE TO authenticated USING (person_id = (SELECT public.looply_legacy_uid()));

-- ---------- 4. Convites, cadastro e troca de @ ----------
ALTER TABLE public.app_settings ADD COLUMN IF NOT EXISTS member_invites boolean NOT NULL DEFAULT true;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username_changed_at timestamptz;
CREATE TABLE IF NOT EXISTS public.username_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  username text NOT NULL, changed_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS username_history_name_idx ON public.username_history (username, changed_at DESC);
ALTER TABLE public.username_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.username_history FROM PUBLIC, anonymous, authenticated;
CREATE TABLE IF NOT EXISTS public.looply_member_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL, inviter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT '' CHECK (char_length(name) <= 60), uses integer NOT NULL DEFAULT 0, max_uses integer NOT NULL DEFAULT 20,
  created_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz);
CREATE UNIQUE INDEX IF NOT EXISTS looply_member_invites_code_idx ON public.looply_member_invites (lower(code));
CREATE INDEX IF NOT EXISTS looply_member_invites_inviter_idx ON public.looply_member_invites (inviter_id, created_at DESC);
ALTER TABLE public.looply_member_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.looply_member_invites FROM PUBLIC, anonymous, authenticated;

CREATE OR REPLACE FUNCTION public.v60_clean_username(p_username text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO '' AS $function$
  SELECT pg_catalog.ltrim(pg_catalog.lower(pg_catalog.btrim(coalesce(p_username, ''))), '@');
$function$;
CREATE OR REPLACE FUNCTION public.v60_username_taken(p_username text, p_except uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT EXISTS (SELECT 1 FROM public.profiles p WHERE pg_catalog.lower(p.username) = p_username AND p.id IS DISTINCT FROM p_except)
    OR EXISTS (SELECT 1 FROM public.username_history h WHERE h.username = p_username AND h.user_id IS DISTINCT FROM p_except AND h.changed_at > pg_catalog.now() - interval '14 days')
    OR EXISTS (SELECT 1 FROM neon_auth."user" u WHERE pg_catalog.lower(u.email) = p_username || '@loooply.app'
      AND NOT EXISTS (SELECT 1 FROM looply_migration.verified_identity_links l WHERE l.neon_user_id = u.id AND l.legacy_user_id = p_except));
$function$;
REVOKE ALL ON FUNCTION public.v60_username_taken(text, uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.v60_username_available(p_username text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT n ~ '^[a-z0-9_]{3,20}$' AND n NOT LIKE 'deleted\_%' AND NOT public.v60_username_taken(n, public.looply_legacy_uid())
  FROM (SELECT public.v60_clean_username(p_username) AS n) x;
$function$;
REVOKE ALL ON FUNCTION public.v60_username_available(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_username_available(text) TO anonymous, authenticated;

-- O nome de usuário entra com um endereço técnico (nome@loooply.app). Só ele é informado, nunca um e-mail pessoal.
CREATE OR REPLACE FUNCTION public.v60_login_alias(p_username text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT pg_catalog.lower(u.email) FROM public.profiles p JOIN looply_migration.verified_identity_links l ON l.legacy_user_id = p.id
    JOIN neon_auth."user" u ON u.id = l.neon_user_id
  WHERE p.username = public.v60_clean_username(p_username) AND u.email ILIKE '%@loooply.app' LIMIT 1;
$function$;
REVOKE ALL ON FUNCTION public.v60_login_alias(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_login_alias(text) TO anonymous, authenticated;

CREATE OR REPLACE FUNCTION public.v60_username_state() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT pg_catalog.jsonb_build_object('username', p.username,
    'can_change', p.username_changed_at IS NULL OR p.username_changed_at + interval '14 days' <= pg_catalog.now(),
    'next_at', CASE WHEN p.username_changed_at + interval '14 days' > pg_catalog.now() THEN p.username_changed_at + interval '14 days' END)
  FROM public.profiles p WHERE p.id = public.looply_legacy_uid();
$function$;
REVOKE ALL ON FUNCTION public.v60_username_state() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_username_state() TO authenticated;

CREATE OR REPLACE FUNCTION public.v60_change_username(p_username text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE actor uuid := public.looply_legacy_uid(); n text := public.v60_clean_username(p_username); me public.profiles%ROWTYPE; account uuid; mail text;
BEGIN
  IF actor IS NULL THEN RAISE EXCEPTION 'login_required' USING ERRCODE = '42501'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('username:' || n, 60));
  SELECT * INTO me FROM public.profiles WHERE id = actor FOR UPDATE;
  IF n !~ '^[a-z0-9_]{3,20}$' OR n LIKE 'deleted\_%' THEN RAISE EXCEPTION 'username_invalid' USING ERRCODE = '22023'; END IF;
  IF n = me.username THEN RETURN pg_catalog.jsonb_build_object('username', n); END IF;
  IF me.username_changed_at + interval '14 days' > pg_catalog.now() THEN RAISE EXCEPTION 'username_locked' USING ERRCODE = '22023'; END IF;
  IF public.v60_username_taken(n, actor) THEN RAISE EXCEPTION 'username_taken' USING ERRCODE = '23505'; END IF;
  INSERT INTO public.username_history (user_id, username) VALUES (actor, me.username);
  PERFORM pg_catalog.set_config('looply.username_change', actor::text, true);
  UPDATE public.profiles SET username = n, username_changed_at = pg_catalog.now(), updated_at = pg_catalog.now() WHERE id = actor;
  PERFORM pg_catalog.set_config('looply.username_change', '', true);
  -- A mesma senha passa a valer com o @ novo.
  SELECT u.id, u.email INTO account, mail FROM looply_migration.verified_identity_links l JOIN neon_auth."user" u ON u.id = l.neon_user_id WHERE l.legacy_user_id = actor;
  IF mail ILIKE '%@loooply.app' THEN
    UPDATE neon_auth."user" SET email = n || '@loooply.app', "updatedAt" = pg_catalog.now() WHERE id = account;
    UPDATE looply_migration.auth_user_inventory SET email = n || '@loooply.app' WHERE source_user_id = actor AND pg_catalog.lower(email) = pg_catalog.lower(mail);
  END IF;
  RETURN pg_catalog.jsonb_build_object('username', n, 'next_at', pg_catalog.now() + interval '14 days');
END $function$;
REVOKE ALL ON FUNCTION public.v60_change_username(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_change_username(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.v60_invite_row(p_code text) RETURNS public.looply_member_invites LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT i.* FROM public.looply_member_invites i WHERE pg_catalog.lower(i.code) = pg_catalog.lower(pg_catalog.btrim(coalesce(p_code, ''))) AND i.revoked_at IS NULL AND i.uses < i.max_uses LIMIT 1;
$function$;
REVOKE ALL ON FUNCTION public.v60_invite_row(text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.v60_invites_state() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT pg_catalog.jsonb_build_object('allowed', public.looply_legacy_uid() IS NOT NULL AND (coalesce(public.v3_self_is_admin(), false) OR coalesce((SELECT s.member_invites FROM public.app_settings s LIMIT 1), true)),
    'admin_id', (SELECT l.legacy_user_id FROM neon_auth."user" u JOIN looply_migration.verified_identity_links l ON l.neon_user_id = u.id JOIN public.profiles p ON p.id = l.legacy_user_id
      WHERE u.role = 'admin' AND NOT coalesce(u.banned, false) AND public.looply_legacy_uid() IS NOT NULL ORDER BY p.created_at LIMIT 1));
$function$;
REVOKE ALL ON FUNCTION public.v60_invites_state() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_invites_state() TO authenticated;

CREATE OR REPLACE FUNCTION public.v60_set_member_invites(p_enabled boolean) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  IF NOT coalesce(public.v3_self_is_admin(), false) THEN RAISE EXCEPTION 'admin_forbidden' USING ERRCODE = '42501'; END IF;
  UPDATE public.app_settings SET member_invites = coalesce(p_enabled, true), updated_at = pg_catalog.now();
  INSERT INTO public.looply_admin_audit_events (actor_id, action, resource_type, purpose, metadata)
    VALUES (public.looply_legacy_uid(), 'member_invites_update', 'app_settings', 'Convites de membros ligados ou desligados no painel', pg_catalog.jsonb_build_object('enabled', p_enabled));
  RETURN true;
END $function$;
REVOKE ALL ON FUNCTION public.v60_set_member_invites(boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_set_member_invites(boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.v60_invite_create(p_name text DEFAULT '') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE actor uuid := public.looply_legacy_uid(); who text; r public.looply_member_invites%ROWTYPE; letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; tail text; i int;
BEGIN
  IF NOT coalesce((public.v60_invites_state()->>'allowed')::boolean, false) THEN RAISE EXCEPTION 'invites_disabled' USING ERRCODE = '42501'; END IF;
  IF (SELECT count(*) FROM public.looply_member_invites x WHERE x.inviter_id = actor AND x.created_at > pg_catalog.now() - interval '1 day') >= 30 THEN RAISE EXCEPTION 'invites_limit' USING ERRCODE = '22023'; END IF;
  SELECT p.username INTO who FROM public.profiles p WHERE p.id = actor;
  FOR attempt IN 1..8 LOOP
    tail := '';
    FOR i IN 1..6 LOOP tail := tail || pg_catalog.substr(letters, 1 + pg_catalog.get_byte(pg_catalog.uuid_send(gen_random_uuid()), 0) % 31, 1); END LOOP;
    BEGIN
      INSERT INTO public.looply_member_invites (code, inviter_id, name) VALUES (who || '-' || tail, actor, pg_catalog.left(pg_catalog.btrim(coalesce(p_name, '')), 60)) RETURNING * INTO r;
      RETURN pg_catalog.to_jsonb(r);
    EXCEPTION WHEN unique_violation THEN NULL; END;
  END LOOP;
  RAISE EXCEPTION 'invite_unavailable' USING ERRCODE = '22023';
END $function$;
REVOKE ALL ON FUNCTION public.v60_invite_create(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_invite_create(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.v60_my_invites() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(i) ORDER BY i.created_at DESC), '[]'::jsonb) FROM public.looply_member_invites i WHERE i.inviter_id = public.looply_legacy_uid() AND i.revoked_at IS NULL;
$function$;
REVOKE ALL ON FUNCTION public.v60_my_invites() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_my_invites() TO authenticated;

CREATE OR REPLACE FUNCTION public.v60_admin_invites() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  IF NOT coalesce(public.v3_self_is_admin(), false) THEN RAISE EXCEPTION 'admin_forbidden' USING ERRCODE = '42501'; END IF;
  RETURN (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(i) || pg_catalog.jsonb_build_object('inviter', pg_catalog.jsonb_build_object('id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar_path', p.avatar_path)) ORDER BY i.created_at DESC), '[]'::jsonb)
    FROM (SELECT * FROM public.looply_member_invites ORDER BY created_at DESC LIMIT 300) i JOIN public.profiles p ON p.id = i.inviter_id);
END $function$;
REVOKE ALL ON FUNCTION public.v60_admin_invites() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_admin_invites() TO authenticated;

CREATE OR REPLACE FUNCTION public.v60_invite_revoke(p_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  UPDATE public.looply_member_invites SET revoked_at = pg_catalog.now() WHERE id = p_id AND revoked_at IS NULL AND (inviter_id = public.looply_legacy_uid() OR coalesce(public.v3_self_is_admin(), false));
  IF NOT FOUND THEN RAISE EXCEPTION 'invite_invalid' USING ERRCODE = '42501'; END IF;
  RETURN true;
END $function$;
REVOKE ALL ON FUNCTION public.v60_invite_revoke(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_invite_revoke(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.v60_suggest_username(p_name text) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE base text; n text; i int := 2;
BEGIN
  base := pg_catalog.lower(pg_catalog.translate(pg_catalog.split_part(pg_catalog.btrim(coalesce(p_name, '')), ' ', 1), 'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'));
  base := pg_catalog.rpad(pg_catalog.left(pg_catalog.regexp_replace(base, '[^a-z0-9]', '', 'g'), 14), 3, '0'); n := base;
  WHILE public.v60_username_taken(n, NULL) AND i < 200 LOOP n := base || i; i := i + 1; END LOOP;
  RETURN n;
END $function$;
REVOKE ALL ON FUNCTION public.v60_suggest_username(text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.v60_invite_info(p_code text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE i public.looply_member_invites%ROWTYPE; p public.profiles%ROWTYPE;
BEGIN
  SELECT * INTO i FROM public.v60_invite_row(p_code); IF i.id IS NULL THEN RAISE EXCEPTION 'invite_invalid' USING ERRCODE = '22023'; END IF;
  SELECT * INTO p FROM public.profiles WHERE id = i.inviter_id;
  RETURN pg_catalog.jsonb_build_object('code', i.code, 'name', i.name, 'suggestion', CASE WHEN i.name <> '' THEN public.v60_suggest_username(i.name) ELSE '' END,
    'inviter', pg_catalog.jsonb_build_object('id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar_path', NULL));
END $function$;
REVOKE ALL ON FUNCTION public.v60_invite_info(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_invite_info(text) TO anonymous, authenticated;

-- Liga uma conta recém-criada ao perfil. A conta só vira perfil com um convite válido.
CREATE OR REPLACE FUNCTION public.v60_new_member(p_neon_user_id uuid, p_username text, p_name text, p_inviter uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE novo uuid := gen_random_uuid(); mail text; key text; conv uuid;
BEGIN
  SELECT u.email INTO mail FROM neon_auth."user" u WHERE u.id = p_neon_user_id FOR UPDATE;
  IF mail IS NULL OR EXISTS (SELECT 1 FROM looply_migration.verified_identity_links l WHERE l.neon_user_id = p_neon_user_id) THEN RAISE EXCEPTION 'account_unavailable' USING ERRCODE = '22023'; END IF;
  INSERT INTO looply_migration.auth_user_inventory (source_user_id, email, email_confirmed, target_user_id, created_at) VALUES (novo, mail, true, p_neon_user_id, pg_catalog.now());
  INSERT INTO looply_auth_compat.legacy_principals (id) VALUES (novo);
  INSERT INTO public.profiles (id, username, display_name, bio, profile_visibility) VALUES (novo, p_username, p_name, '', 'members');
  INSERT INTO looply_migration.verified_identity_links (legacy_user_id, neon_user_id, proof) VALUES (novo, p_neon_user_id, 'verified_email');
  UPDATE neon_auth."user" SET "emailVerified" = true, role = 'user', "updatedAt" = pg_catalog.now() WHERE id = p_neon_user_id;
  IF p_inviter IS NOT NULL THEN
    INSERT INTO public.follows (follower_id, following_id) VALUES (novo, p_inviter), (p_inviter, novo) ON CONFLICT DO NOTHING;
    key := least(novo::text, p_inviter::text) || ':' || greatest(novo::text, p_inviter::text);
    INSERT INTO public.conversations (kind, created_by, direct_key) VALUES ('direct', novo, key) RETURNING id INTO conv;
    INSERT INTO public.conversation_participants (conversation_id, user_id) VALUES (conv, novo), (conv, p_inviter);
    INSERT INTO public.notifications (recipient_id, actor_id, kind, resource_id, event_id, preview) VALUES (p_inviter, novo, 'invite_joined', novo, novo, 'entrou no Looply pelo seu convite.') ON CONFLICT DO NOTHING;
  END IF;
  RETURN novo;
END $function$;
REVOKE ALL ON FUNCTION public.v60_new_member(uuid, text, text, uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.v60_signup(p_code text, p_username text, p_name text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE i public.looply_member_invites%ROWTYPE; n text := public.v60_clean_username(p_username); nome text := pg_catalog.left(pg_catalog.btrim(coalesce(p_name, '')), 60); conta uuid := auth.uid(); novo uuid;
BEGIN
  IF conta IS NULL THEN RAISE EXCEPTION 'login_required' USING ERRCODE = '42501'; END IF;
  SELECT x.* INTO i FROM public.looply_member_invites x WHERE pg_catalog.lower(x.code) = pg_catalog.lower(pg_catalog.btrim(coalesce(p_code, ''))) AND x.revoked_at IS NULL AND x.uses < x.max_uses FOR UPDATE;
  IF i.id IS NULL THEN RAISE EXCEPTION 'invite_invalid' USING ERRCODE = '22023'; END IF;
  IF nome = '' THEN RAISE EXCEPTION 'name_required' USING ERRCODE = '22023'; END IF;
  IF n !~ '^[a-z0-9_]{3,20}$' OR n LIKE 'deleted\_%' THEN RAISE EXCEPTION 'username_invalid' USING ERRCODE = '22023'; END IF;
  -- A própria conta recém-criada já usa este endereço; só outra pessoa com o mesmo nome impede.
  IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.username = n) OR EXISTS (SELECT 1 FROM public.username_history h WHERE h.username = n AND h.changed_at > pg_catalog.now() - interval '14 days')
    OR NOT EXISTS (SELECT 1 FROM neon_auth."user" u WHERE u.id = conta AND pg_catalog.lower(u.email) = n || '@loooply.app') THEN RAISE EXCEPTION 'username_taken' USING ERRCODE = '23505'; END IF;
  novo := public.v60_new_member(conta, n, nome, i.inviter_id);
  UPDATE public.looply_member_invites SET uses = uses + 1 WHERE id = i.id;
  RETURN pg_catalog.jsonb_build_object('user_id', novo, 'username', n);
END $function$;
REVOKE ALL ON FUNCTION public.v60_signup(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_signup(text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.v60_admin_link_user(p_neon_user_id uuid, p_username text, p_name text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE n text := public.v60_clean_username(p_username); nome text := pg_catalog.left(pg_catalog.btrim(coalesce(p_name, '')), 60); actor uuid := public.looply_legacy_uid(); novo uuid;
BEGIN
  IF NOT coalesce(public.v3_self_is_admin(), false) OR actor IS NULL THEN RAISE EXCEPTION 'admin_forbidden' USING ERRCODE = '42501'; END IF;
  IF nome = '' THEN RAISE EXCEPTION 'name_required' USING ERRCODE = '22023'; END IF;
  IF n !~ '^[a-z0-9_]{3,20}$' OR n LIKE 'deleted\_%' THEN RAISE EXCEPTION 'username_invalid' USING ERRCODE = '22023'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.username = n) THEN RAISE EXCEPTION 'username_taken' USING ERRCODE = '23505'; END IF;
  novo := public.v60_new_member(p_neon_user_id, n, nome, actor);
  INSERT INTO public.looply_admin_audit_events (actor_id, action, resource_type, resource_id, purpose, metadata) VALUES (actor, 'user_create_quick', 'profiles', novo, 'Cadastro rápido de pessoa', pg_catalog.jsonb_build_object('username', n));
  RETURN pg_catalog.jsonb_build_object('user_id', novo, 'username', n, 'name', nome);
END $function$;
REVOKE ALL ON FUNCTION public.v60_admin_link_user(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_admin_link_user(uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.v60_admin_neon_id(p_profile_id uuid) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  IF NOT coalesce(public.v3_self_is_admin(), false) THEN RAISE EXCEPTION 'admin_forbidden' USING ERRCODE = '42501'; END IF;
  RETURN (SELECT l.neon_user_id FROM looply_migration.verified_identity_links l WHERE l.legacy_user_id = p_profile_id);
END $function$;
REVOKE ALL ON FUNCTION public.v60_admin_neon_id(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_admin_neon_id(uuid) TO authenticated;

-- ---------- 5. Conversas em um pedido só ----------
-- Usa as regras de acesso de quem pede (SECURITY INVOKER); substitui dez consultas grandes por uma resposta pequena.
CREATE OR REPLACE FUNCTION public.v60_rooms() RETURNS jsonb LANGUAGE sql STABLE SET search_path TO '' AS $function$
  WITH eu AS MATERIALIZED (SELECT public.looply_legacy_uid() AS id),
  mine AS MATERIALIZED (SELECT c.* FROM public.conversations c ORDER BY c.updated_at DESC LIMIT 200),
  st AS MATERIALIZED (SELECT * FROM public.v44_chat_room_state(ARRAY(SELECT id FROM mine))),
  dr AS MATERIALIZED (SELECT * FROM public.v45_chat_read_drafts()),
  un AS MATERIALIZED (SELECT n.conversation_id, count(*)::int AS n FROM public.chat_notifications n, eu WHERE n.user_id = eu.id AND n.read_at IS NULL GROUP BY 1)
  SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(m) || pg_catalog.jsonb_build_object(
    'conversation_participants', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('user_id', p.user_id, 'last_read_at', p.last_read_at)), '[]'::jsonb) FROM public.conversation_participants p WHERE p.conversation_id = m.id),
    'last', (SELECT pg_catalog.jsonb_build_object('id', x.id, 'conversation_id', x.conversation_id, 'sender_id', x.sender_id, 'body', pg_catalog.left(x.body, 220), 'created_at', x.created_at, 'read_at', x.read_at, 'delivered_at', x.delivered_at,
        'chat_media', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('mime_type', k.mime_type)), '[]'::jsonb) FROM public.chat_media k WHERE k.message_id = x.id),
        'chat_sticker_messages', (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('sticker_id', k.sticker_id)), '[]'::jsonb) FROM public.chat_sticker_messages k WHERE k.message_id = x.id))
      FROM (SELECT * FROM public.chat_messages y WHERE y.conversation_id = m.id ORDER BY y.created_at DESC LIMIT 1) x),
    'undelivered', EXISTS (SELECT 1 FROM public.chat_messages y, eu WHERE y.conversation_id = m.id AND y.sender_id <> eu.id AND y.delivered_at IS NULL),
    'unread', coalesce((SELECT un.n FROM un WHERE un.conversation_id = m.id), 0),
    'pref', (SELECT pg_catalog.to_jsonb(f) - 'user_id' FROM public.chat_ultra_preferences f, eu WHERE f.conversation_id = m.id AND f.user_id = eu.id LIMIT 1),
    'nickname', (SELECT k.nickname FROM public.conversation_nicknames k, eu WHERE k.conversation_id = m.id AND k.user_id = eu.id LIMIT 1),
    'state', (SELECT pg_catalog.to_jsonb(st) - 'conversation_id' FROM st WHERE st.conversation_id = m.id),
    'draft', (SELECT pg_catalog.left(dr.body, 400) FROM dr WHERE dr.conversation_id = m.id),
    'cover', (SELECT g.storage_path FROM public.group_covers g WHERE g.conversation_id = m.id),
    'fav', EXISTS (SELECT 1 FROM public.conversation_favorites f, eu WHERE f.conversation_id = m.id AND f.user_id = eu.id))
    ORDER BY m.updated_at DESC), '[]'::jsonb) FROM mine m;
$function$;
REVOKE ALL ON FUNCTION public.v60_rooms() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_rooms() TO authenticated;

-- ---------- 6. Pulso: diz só o que mudou, em poucos bytes ----------
-- O aplicativo compara estas marcas e recarrega apenas a parte que mudou. Nenhum conteúdo é devolvido.
-- Cartas que a pessoa recebeu e ainda não abriu.
CREATE OR REPLACE FUNCTION public.v60_unread_letters() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(pg_catalog.array_agg(l.id), ARRAY[]::uuid[]) FROM public.community_letters l
   WHERE l.recipient_id = public.looply_legacy_uid() AND l.sender_id IS DISTINCT FROM l.recipient_id
     AND NOT EXISTS (SELECT 1 FROM public.looply_community_letter_reads r WHERE r.letter_id = l.id AND r.reader_id = l.recipient_id)
$$;
REVOKE ALL ON FUNCTION public.v60_unread_letters() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_unread_letters() TO authenticated;

CREATE OR REPLACE FUNCTION public.v60_pulse() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); cs uuid[]; r jsonb;
BEGIN
  IF eu IS NULL THEN RAISE EXCEPTION 'login_required' USING ERRCODE = '42501'; END IF;
  SELECT coalesce(pg_catalog.array_agg(conversation_id), '{}') INTO cs FROM public.conversation_participants WHERE user_id = eu;
  SELECT pg_catalog.jsonb_object_agg(k, pg_catalog.left(pg_catalog.md5(v), 10)) INTO r FROM (VALUES
    ('chat', (SELECT concat_ws('|',
      (SELECT concat_ws(',', count(*), max(m.created_at), max(m.updated_at), max(m.read_at), max(m.delivered_at)) FROM public.chat_messages m WHERE m.conversation_id = ANY (cs)),
      (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.chat_message_reactions x WHERE x.conversation_id = ANY (cs)),
      (SELECT count(*) FROM public.chat_media x WHERE x.conversation_id = ANY (cs)),
      (SELECT concat_ws(',', count(*), max(x.joined_at), max(x.last_read_at)) FROM public.conversation_participants x WHERE x.conversation_id = ANY (cs)),
      (SELECT concat_ws(',', count(*), max(x.updated_at)) FROM public.conversations x WHERE x.id = ANY (cs)),
      (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.chat_notifications x WHERE x.user_id = eu AND x.read_at IS NULL),
      (SELECT concat_ws(',', count(*), max(x.updated_at)) FROM public.chat_ultra_preferences x WHERE x.user_id = eu),
      (SELECT concat_ws(',', count(*), max(x.updated_at)) FROM public.group_covers x WHERE x.conversation_id = ANY (cs)),
      (SELECT concat_ws(',', count(*), max(x.created_at), sum(x.option_index)) FROM public.chat_poll_votes x JOIN public.chat_messages m ON m.id = x.message_id WHERE m.conversation_id = ANY (cs)),
      (SELECT count(*) FROM public.chat_user_blocks x WHERE x.user_id = eu OR x.blocked_user_id = eu)))),
    ('avisos', (SELECT concat_ws(',', count(*), max(n.created_at), count(*) FILTER (WHERE n.read_at IS NULL)) FROM public.notifications n WHERE n.recipient_id = eu)),
    ('cartas', (SELECT concat_ws('|',
      (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.community_letters x WHERE x.sender_id = eu OR x.recipient_id = eu),
      (SELECT concat_ws(',', count(*), max(x.read_at)) FROM public.looply_community_letter_reads x WHERE x.reader_id = eu),
      (SELECT concat_ws(',', count(*), max(x.updated_at)) FROM public.scheduled_letters x WHERE x.sender_id = eu),
      (SELECT concat_ws(',', count(*), max(x.imported_at)) FROM public.archived_cards x WHERE x.recipient_id = eu)))),
    ('feed', (SELECT concat_ws('|',
      (SELECT concat_ws(',', count(*), max(x.created_at), max(x.updated_at)) FROM public.posts x),
      (SELECT count(*) FROM public.post_media x),
      (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.comments x),
      (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.post_likes x),
      (SELECT concat_ws(',', count(*), max(x.updated_at)) FROM public.post_reactions x),
      (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.comment_likes x),
      (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.follows x)))),
    ('agora', (SELECT concat_ws('|',
      (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.stories x WHERE x.expires_at > pg_catalog.now()),
      (SELECT count(*) FROM public.story_media x JOIN public.stories s ON s.id = x.story_id WHERE s.expires_at > pg_catalog.now()),
      (SELECT concat_ws(',', count(*), max(x.viewed_at)) FROM public.story_views x JOIN public.stories s ON s.id = x.story_id WHERE s.expires_at > pg_catalog.now() AND (s.author_id = eu OR x.viewer_id = eu)),
      (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.story_likes x JOIN public.stories s ON s.id = x.story_id WHERE s.expires_at > pg_catalog.now()),
      (SELECT count(*) FROM public.story_votes x JOIN public.stories s ON s.id = x.story_id WHERE s.expires_at > pg_catalog.now())))),
    ('galeria', (SELECT concat_ws('|',
      (SELECT concat_ws(',', count(*), max(x.created_at), count(*) FILTER (WHERE x.publication_state = 'published'), count(*) FILTER (WHERE x.visibility = 'exclusive'), count(x.private_owner_id), sum(pg_catalog.length(x.caption))) FROM public.community_gallery_media x),
      (SELECT concat_ws(',', count(*), max(x.updated_at)) FROM public.gallery_albums x), (SELECT concat_ws(',', count(*), max(x.added_at)) FROM public.gallery_album_items x),
      (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.gallery_media_people x), (SELECT max(x.updated_at) FROM public.gallery_media_descriptions x), (SELECT max(x.updated_at) FROM public.gallery_media_adjustments x),
      (SELECT concat_ws(',', count(*), max(x.pinned_at)) FROM public.gallery_media_pins x), (SELECT count(*) FROM public.gallery_private_items x WHERE x.user_id = eu),
      (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.community_gallery_media_likes x), (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.archive_media_likes x),
      (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.community_gallery_comments x), (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.archive_media_comments x), (SELECT count(*) FROM public.archive_media x)))),
    ('musica', (SELECT concat_ws('|',
      (SELECT concat_ws(',', count(*), max(x.updated_at)) FROM public.music_library x), (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.music_dedications x),
      (SELECT concat_ws(',', count(*), max(x.created_at), count(*) FILTER (WHERE x.visibility = 'private')) FROM public.music_comments x), (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.music_page_comments x), (SELECT concat_ws(',', count(*), max(x.created_at)) FROM public.music_track_comments x)))),
    ('jogos', (SELECT concat_ws('|',
      (SELECT concat_ws(',', count(*), max(x.updated_at)) FROM public.looply_ttt_games x WHERE x.conversation_id = ANY (cs)), (SELECT concat_ws(',', count(*), max(x.updated_at)) FROM public.looply_gartic_games x WHERE x.conversation_id = ANY (cs)),
      (SELECT concat_ws(',', count(*), sum(p.score), max(p.joined_at)) FROM public.looply_gartic_players p JOIN public.looply_gartic_games x ON x.id = p.game_id WHERE x.conversation_id = ANY (cs)),
      (SELECT concat_ws(',', count(*), max(i.updated_at)) FROM public.looply_gartic_invites i WHERE i.user_id = eu OR i.invited_by = eu)))),
    ('geral', (SELECT concat_ws('|',
      (SELECT concat_ws(',', count(*), max(x.updated_at)) FROM public.profiles x), (SELECT max(x.updated_at) FROM public.app_settings x), (SELECT max(x.updated_at) FROM public.looply_admin_feature_flags x),
      (SELECT concat_ws(',', count(*), max(x.created_at), count(*) FILTER (WHERE x.is_active)) FROM public.global_announcements x), (SELECT count(*) FROM public.secret_messages x WHERE x.recipient_id = eu AND NOT x.is_read))))
  ) t(k, v);
  -- Números dos avisos, o mais novo de cada tipo, quem liga e quem digita agora.
  RETURN pg_catalog.jsonb_build_object('m', r,
    'n', pg_catalog.jsonb_build_object(
      'chat', (SELECT count(DISTINCT x.conversation_id) FROM public.chat_notifications x WHERE x.user_id = eu AND x.read_at IS NULL),
      'avisos', (SELECT count(*) FROM public.notifications x WHERE x.recipient_id = eu AND x.read_at IS NULL),
      'cartas', pg_catalog.cardinality(public.v60_unread_letters())),
    'chat', (SELECT coalesce(pg_catalog.jsonb_agg(z ORDER BY z.em DESC), '[]'::jsonb) FROM (
        SELECT x.id, x.conversation_id AS c, m.sender_id AS de, pg_catalog.left(m.body, 180) AS texto, x.created_at AS em,
          (SELECT k.mime_type FROM public.chat_media k WHERE k.message_id = m.id LIMIT 1) AS tipo, EXISTS (SELECT 1 FROM public.chat_sticker_messages k WHERE k.message_id = m.id) AS figura,
          coalesce((SELECT f.is_muted FROM public.chat_ultra_preferences f WHERE f.user_id = eu AND f.conversation_id = x.conversation_id LIMIT 1), false) AS mudo
        FROM public.chat_notifications x JOIN public.chat_messages m ON m.id = x.message_id WHERE x.user_id = eu AND x.read_at IS NULL ORDER BY x.created_at DESC LIMIT 6) z),
    'avisos', (SELECT coalesce(pg_catalog.jsonb_agg(z ORDER BY z.em DESC), '[]'::jsonb) FROM (
        SELECT x.id, x.actor_id AS de, x.kind AS tipo, x.resource_id AS alvo, x.preview AS texto, x.created_at AS em FROM public.notifications x WHERE x.recipient_id = eu AND x.read_at IS NULL ORDER BY x.created_at DESC LIMIT 6) z),
    'cartas', (SELECT coalesce(pg_catalog.jsonb_agg(z ORDER BY z.em DESC), '[]'::jsonb) FROM (
        SELECT x.id, x.sender_id AS de, x.id AS carta, x.created_at AS em FROM public.community_letters x WHERE x.id = ANY (public.v60_unread_letters()) ORDER BY x.created_at DESC LIMIT 6) z),
    'liga', (SELECT coalesce(max(e.id), 0) FROM looply_migration.call_signal_events e WHERE e.conversation_id = ANY (cs) AND e.sender_id <> eu AND e.created_at > pg_catalog.now() - interval '50 seconds'),
    'digita', (SELECT coalesce(pg_catalog.jsonb_agg(DISTINCT t.conversation_id), '[]'::jsonb) FROM public.chat_typing_state t WHERE t.conversation_id = ANY (cs) AND t.user_id <> eu AND t.last_typed_at > pg_catalog.now() - interval '9 seconds'));
END $function$;
REVOKE ALL ON FUNCTION public.v60_pulse() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_pulse() TO authenticated;

-- Reações das publicações: a regra antiga consultava a lista de bloqueios, que ninguém pode ler, e a leitura falhava.
CREATE OR REPLACE FUNCTION public.v60_blocked_with(p_other uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.chat_user_blocks b WHERE (b.user_id = public.looply_legacy_uid() AND b.blocked_user_id = p_other) OR (b.user_id = p_other AND b.blocked_user_id = public.looply_legacy_uid()))
$$;
REVOKE ALL ON FUNCTION public.v60_blocked_with(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_blocked_with(uuid) TO authenticated;
DROP POLICY IF EXISTS premium_post_reactions_read ON public.post_reactions;
CREATE POLICY premium_post_reactions_read ON public.post_reactions FOR SELECT TO authenticated
  USING (public.looply_legacy_uid() IS NOT NULL AND public.v3_can_view_post(post_id) AND NOT public.v60_blocked_with(user_id));

-- Conversas favoritas: cada pessoa lê, marca e desmarca as próprias.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversation_favorites TO authenticated;
DROP POLICY IF EXISTS v60_favoritas ON public.conversation_favorites;
CREATE POLICY v60_favoritas ON public.conversation_favorites FOR ALL TO authenticated
  USING (user_id = public.looply_legacy_uid()) WITH CHECK (user_id = public.looply_legacy_uid() AND public.v3_is_conversation_participant(conversation_id));

-- ---------- Cartas ----------
-- A carta agendada leva papel, letra, tinta e anexos; ela nasce com o mesmo número usado para cifrar os anexos.
ALTER TABLE public.scheduled_letters ADD COLUMN IF NOT EXISTS carta_id uuid;
ALTER TABLE public.scheduled_letters ADD COLUMN IF NOT EXISTS model_style jsonb;
ALTER TABLE public.scheduled_letters ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb;
CREATE OR REPLACE FUNCTION public.looply_copy_scheduled_letter_seal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
DECLARE s record;
BEGIN
  SELECT x.seal, x.model_style, x.attachments, x.carta_id INTO s FROM public.scheduled_letters x
   WHERE x.id = NEW.scheduled_letter_id AND x.sender_id = NEW.sender_id AND x.recipient_id = NEW.recipient_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF s.carta_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.community_letters c WHERE c.id = s.carta_id) THEN NEW.id := s.carta_id; END IF;
  IF s.model_style IS NOT NULL THEN NEW.model_style := coalesce(NEW.model_style, '{}'::jsonb) || s.model_style; END IF;
  IF pg_catalog.jsonb_typeof(s.attachments) = 'array' AND pg_catalog.jsonb_array_length(s.attachments) > 0 THEN NEW.attachments := s.attachments; END IF;
  IF s.seal IS NOT NULL THEN NEW.model_style := coalesce(NEW.model_style, '{}'::jsonb) || pg_catalog.jsonb_build_object('seal', s.seal); END IF;
  RETURN NEW;
END $function$;
CREATE OR REPLACE FUNCTION public.v60_schedule_letter(p_id uuid, p_request_id uuid, p_letter_id uuid, p_recipient_id uuid, p_subject text, p_body text, p_is_protected boolean,
  p_password_salt text, p_password_iv text, p_password_ciphertext text, p_password_hint text, p_deliver_at timestamptz, p_seal text, p_model_style jsonb, p_attachments jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); alvo uuid := p_id;
BEGIN
  IF eu IS NULL THEN RAISE EXCEPTION 'authentication_required' USING ERRCODE = '42501'; END IF;
  IF pg_catalog.jsonb_typeof(coalesce(p_attachments, '[]'::jsonb)) <> 'array' OR pg_catalog.length(coalesce(p_attachments, '[]'::jsonb)::text) > 20000 OR pg_catalog.length(coalesce(p_model_style, '{}'::jsonb)::text) > 4000
     OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb)) a WHERE p_letter_id IS NULL OR a->>'path' IS NULL OR pg_catalog.left(a->>'path', 37) <> p_letter_id::text || '/') THEN
    RAISE EXCEPTION 'invalid_letter' USING ERRCODE = '22023'; END IF;
  IF alvo IS NULL THEN
    alvo := public.v29_create_scheduled_letter(p_request_id, p_recipient_id, p_subject, p_body, p_is_protected, p_password_salt, p_password_iv, p_password_ciphertext, p_password_hint, p_deliver_at, p_seal);
  ELSIF NOT public.v29_update_scheduled_letter(p_id, p_recipient_id, p_subject, p_body, p_is_protected, p_password_salt, p_password_iv, p_password_ciphertext, p_password_hint, p_deliver_at, p_seal) THEN
    RAISE EXCEPTION 'scheduled_letter_unavailable' USING ERRCODE = '42501'; END IF;
  UPDATE public.scheduled_letters x SET carta_id = coalesce(p_letter_id, x.carta_id), model_style = coalesce(p_model_style, x.model_style), attachments = coalesce(p_attachments, '[]'::jsonb)
   WHERE x.id = alvo AND x.sender_id = eu AND x.status IN ('scheduled', 'failed');
  RETURN alvo;
END $function$;
REVOKE ALL ON FUNCTION public.v60_schedule_letter(uuid,uuid,uuid,uuid,text,text,boolean,text,text,text,text,timestamptz,text,jsonb,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_schedule_letter(uuid,uuid,uuid,uuid,text,text,boolean,text,text,text,text,timestamptz,text,jsonb,jsonb) TO authenticated;
-- Quem escreveu pode corrigir a própria carta. Remetente, destinatário e data nunca mudam; quem recebe não altera o conteúdo.
CREATE OR REPLACE FUNCTION public.guard_community_letter_sender_update() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.sender_id IS DISTINCT FROM OLD.sender_id OR NEW.recipient_id IS DISTINCT FROM OLD.recipient_id OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'A carta não muda de remetente, destinatário nem data' USING ERRCODE = '42501'; END IF;
  IF OLD.sender_id = public.looply_legacy_uid() OR coalesce(public.v3_self_is_admin(), false) THEN RETURN NEW; END IF;
  IF NEW.subject IS DISTINCT FROM OLD.subject OR NEW.body IS DISTINCT FROM OLD.body OR NEW.is_protected IS DISTINCT FROM OLD.is_protected OR NEW.password_salt IS DISTINCT FROM OLD.password_salt
     OR NEW.password_iv IS DISTINCT FROM OLD.password_iv OR NEW.password_ciphertext IS DISTINCT FROM OLD.password_ciphertext OR NEW.attachments IS DISTINCT FROM OLD.attachments
     OR NEW.password_hint IS DISTINCT FROM OLD.password_hint OR NEW.password_hints IS DISTINCT FROM OLD.password_hints OR NEW.model_style IS DISTINCT FROM OLD.model_style THEN
    RAISE EXCEPTION 'Só quem escreveu altera a carta' USING ERRCODE = '42501'; END IF;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS community_letters_guard_sender_update ON public.community_letters;
CREATE TRIGGER community_letters_guard_sender_update BEFORE UPDATE ON public.community_letters FOR EACH ROW EXECUTE FUNCTION public.guard_community_letter_sender_update();

-- ---------- Galeria: quem vê ----------
-- O dono decide nas próprias fotos, antes ou depois de publicar; a administração, em todas.
CREATE OR REPLACE FUNCTION public.v60_gallery_audience(p_media_id uuid, p_visibility text, p_viewer_ids uuid[]) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); dono uuid;
BEGIN
  SELECT m.owner_id INTO dono FROM public.community_gallery_media m WHERE m.id = p_media_id;
  IF NOT FOUND OR eu IS NULL OR NOT (dono = eu OR coalesce(public.v3_self_is_admin(), false)) THEN RAISE EXCEPTION 'media_unavailable' USING ERRCODE = '42501'; END IF;
  IF p_visibility IS NULL OR p_visibility NOT IN ('members', 'exclusive') OR coalesce(pg_catalog.cardinality(p_viewer_ids), 0) > 200 THEN RAISE EXCEPTION 'invalid_audience' USING ERRCODE = '22023'; END IF;
  DELETE FROM public.gallery_media_viewers WHERE media_id = p_media_id;
  IF p_visibility = 'exclusive' THEN
    INSERT INTO public.gallery_media_viewers(media_id, user_id)
      SELECT p_media_id, p.id FROM public.profiles p WHERE p.id = dono OR p.id = ANY (coalesce(p_viewer_ids, ARRAY[]::uuid[])) ON CONFLICT DO NOTHING;
  END IF;
  UPDATE public.community_gallery_media SET visibility = p_visibility WHERE id = p_media_id;
  RETURN true;
END $function$;
REVOKE ALL ON FUNCTION public.v60_gallery_audience(uuid, text, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_gallery_audience(uuid, text, uuid[]) TO authenticated;

-- ---------- O que cada pessoa corrige ou apaga do que é dela ----------
DO $$ DECLARE r record; eu text := '(SELECT public.looply_legacy_uid())'; BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('gallery_media_descriptions', 'v60_descricao_apaga', 'DELETE', 'user_id'),
    ('letter_event_notifications', 'v60_carta_lida', 'UPDATE', 'recipient_id'),
    ('music_comments', 'v60_comentario_corrige', 'UPDATE', 'author_id'), ('music_comments', 'v60_comentario_apaga', 'DELETE', 'author_id'),
    ('music_library', 'v60_musica_corrige', 'UPDATE', 'owner_id'),
    ('music_track_comments', 'v60_faixa_apaga', 'DELETE', 'author_id'), ('music_page_comments', 'v60_pagina_apaga', 'DELETE', 'author_id'), ('admin_music_track_comments', 'v60_faixa_adm_apaga', 'DELETE', 'author_id'),
    ('notifications', 'v60_aviso_apaga', 'DELETE', 'recipient_id')) x(tabela, nome, op, dono)
  LOOP
    CONTINUE WHEN NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = r.tabela AND c.column_name = r.dono);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.nome, r.tabela);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR %s TO authenticated USING (%I = %s)%s', r.nome, r.tabela, r.op, r.dono, eu, CASE WHEN r.op = 'UPDATE' THEN format(' WITH CHECK (%I = %s)', r.dono, eu) ELSE '' END);
  END LOOP;
END $$;
GRANT DELETE ON public.gallery_media_descriptions, public.music_comments, public.notifications, public.music_track_comments, public.music_page_comments, public.admin_music_track_comments TO authenticated;
-- a administração modera os comentários das músicas
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['music_track_comments', 'music_page_comments', 'admin_music_track_comments', 'music_comments'] LOOP
  EXECUTE format('DROP POLICY IF EXISTS v60_modera ON public.%I', t); EXECUTE format('CREATE POLICY v60_modera ON public.%I FOR DELETE TO authenticated USING ((SELECT coalesce(public.v3_self_is_admin(), false)))', t);
END LOOP; END $$;
GRANT UPDATE (read_at) ON public.letter_event_notifications TO authenticated;
GRANT UPDATE (body, visibility) ON public.music_comments TO authenticated;
GRANT UPDATE (title, artist, listen_url, note, updated_at) ON public.music_library TO authenticated;

-- A administração é reconhecida pelo papel da conta, não mais pelo @ fixo: assim ela também pode trocar de @.
CREATE OR REPLACE FUNCTION public.v60_admin_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id FROM neon_auth."user" u JOIN looply_migration.verified_identity_links l ON l.neon_user_id = u.id JOIN public.profiles p ON p.id = l.legacy_user_id
   WHERE u.role = 'admin' AND NOT coalesce(u.banned, false) ORDER BY (p.username = 'peixinho') DESC, p.created_at LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.v60_admin_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_admin_id() TO authenticated;
DO $x$ DECLARE f record; d text; n text; BEGIN
  FOR f IN SELECT p.oid FROM pg_catalog.pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f' AND p.proname <> 'v60_admin_id' AND p.prosrc ~* 'username\)?\s*=\s*''peixinho''' LOOP
    d := pg_catalog.pg_get_functiondef(f.oid);
    n := pg_catalog.regexp_replace(d, '(pg_catalog\.)?lower\((\w+)\.username\)\s*=\s*''peixinho''', '\2.id = public.v60_admin_id()', 'g');
    n := pg_catalog.regexp_replace(n, '(pg_catalog\.)?lower\(username\)\s*=\s*''peixinho''', 'id = public.v60_admin_id()', 'g');
    n := pg_catalog.regexp_replace(n, 'target_username\s*=\s*''peixinho''', 'target_id = public.v60_admin_id()', 'g');
    n := pg_catalog.regexp_replace(n, '(\w+)\.username\s*=\s*''peixinho''', '\1.id = public.v60_admin_id()', 'g');
    n := pg_catalog.regexp_replace(n, '\musername\s*=\s*''peixinho''', 'id = public.v60_admin_id()', 'g');
    IF n <> d THEN EXECUTE n; END IF;
  END LOOP;
END $x$;
-- Cada pessoa pode trocar a própria playlist (antes só a administração).
CREATE OR REPLACE FUNCTION public.v6_guard_playlist_url_update() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $function$
BEGIN
  IF NEW.playlist_url IS DISTINCT FROM OLD.playlist_url AND NEW.id IS DISTINCT FROM (SELECT public.looply_legacy_uid())
     AND NOT coalesce((SELECT public.v3_self_is_admin()), false) THEN
    RAISE EXCEPTION 'Only administrators may change playlist URL' USING ERRCODE = '42501'; END IF;
  RETURN NEW;
END $function$;
-- As playlists que só existiam dentro do aplicativo antigo passam a ficar no perfil de cada pessoa.
DO $x$ DECLARE t name; BEGIN
  SELECT g.tgname INTO t FROM pg_catalog.pg_trigger g WHERE g.tgrelid = 'public.profiles'::regclass AND g.tgfoid = 'public.v6_guard_playlist_url_update()'::regprocedure;
  IF t IS NOT NULL THEN EXECUTE pg_catalog.format('ALTER TABLE public.profiles DISABLE TRIGGER %I', t); END IF;
  UPDATE public.profiles p SET playlist_url = 'https://www.youtube.com/playlist?list=' || x.lista FROM (VALUES ('misol', 'PLUZFdmgmipvI'), ('yara', 'PLCn4CAsA_tiM'), ('patati', 'PLE0tcB0gaSzM'), ('peixinho', 'PLD5PXwJcU-Sg')) AS x(nome, lista)
    WHERE p.username = x.nome AND coalesce(p.playlist_url, '') = '';
  IF t IS NOT NULL THEN EXECUTE pg_catalog.format('ALTER TABLE public.profiles ENABLE TRIGGER %I', t); END IF;
END $x$;

-- Registro sem as consultas automáticas e o movimento dos últimos sete dias, para o painel.
CREATE OR REPLACE FUNCTION public.v60_admin_audit() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  IF NOT coalesce(public.v3_self_is_admin(), false) THEN RAISE EXCEPTION 'admin_forbidden' USING ERRCODE = '42501'; END IF;
  RETURN (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', a.id, 'action', a.action, 'actor_id', a.actor_id, 'created_at', a.created_at) ORDER BY a.created_at DESC), '[]'::jsonb)
    FROM (SELECT * FROM public.looply_admin_audit_events WHERE action <> 'read' AND action !~ '(_list|stats|heatmap|health|safe_query|status|check_availability)$' ORDER BY created_at DESC LIMIT 200) a);
END $function$;
REVOKE ALL ON FUNCTION public.v60_admin_audit() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_admin_audit() TO authenticated;
CREATE OR REPLACE FUNCTION public.v60_admin_week() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
  IF NOT coalesce(public.v3_self_is_admin(), false) THEN RAISE EXCEPTION 'admin_forbidden' USING ERRCODE = '42501'; END IF;
  RETURN (SELECT pg_catalog.jsonb_agg((SELECT count(*) FROM public.posts p WHERE p.created_at <= pg_catalog.now() - d * interval '1 day' AND p.created_at > pg_catalog.now() - (d + 1) * interval '1 day') ORDER BY d DESC) FROM pg_catalog.generate_series(0, 6) d);
END $function$;
REVOKE ALL ON FUNCTION public.v60_admin_week() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.v60_admin_week() TO authenticated;

-- Registro da administração: a função parava com erro ao ler "audit" e "profiles".
DO $x$ DECLARE d text := pg_catalog.pg_get_functiondef('public.v12_admin_read(text,uuid,integer,text)'::regprocedure); n text; BEGIN
  IF d !~ 'ELSE NULL;\s*END CASE;\s*IF p_resource' THEN
    n := pg_catalog.regexp_replace(d, '\mEND CASE;(\s*)IF p_resource = ''audit'' THEN', 'ELSE NULL; END CASE;\1IF p_resource = ''audit'' THEN');
    IF n <> d THEN EXECUTE n; END IF;
  END IF;
END $x$;

-- Corrigir uma carta antiga sem dica de senha parava com erro: a dica guardada agora permanece.
DO $x$ DECLARE d text := pg_catalog.pg_get_functiondef('public.v12_admin_action(text,jsonb)'::regprocedure); n text; BEGIN
  n := pg_catalog.replace(d, 'password_hint=nullif(patch->>''password_hint'','''')', 'password_hint=coalesce(patch->>''password_hint'',password_hint,'''')');
  IF n <> d THEN EXECUTE n; END IF;
END $x$;
-- Excluir conta parava com erro: o nome da variável era igual ao da coluna.
DO $x$ DECLARE d text := pg_catalog.pg_get_functiondef('public.v53_admin_account_action(text,jsonb)'::regprocedure); n text; BEGIN
  n := pg_catalog.regexp_replace(d, 'WHERE legacy_user_id\s*=\s*target_id AND neon_user_id\s*=\s*neon_user_id', 'WHERE legacy_user_id = target_id');
  IF n <> d THEN EXECUTE n; END IF;
END $x$;
-- Trocar a senha de uma carta antiga sabendo a senha atual: a função existia, mas ninguém tinha permissão de usar (ela mesma confere se é a administração).
GRANT EXECUTE ON FUNCTION public.v13_admin_change_archived_card_password(uuid, text, text, text) TO authenticated;

-- Carta antiga pode ser guardada para qualquer pessoa (antes só três nomes eram aceitos).
ALTER TABLE public.archived_cards DROP CONSTRAINT IF EXISTS archived_cards_original_file_check;
ALTER TABLE public.archived_cards ADD CONSTRAINT archived_cards_original_file_check CHECK (original_file ~* '^[a-z0-9_]{3,30}carta(privada)?[0-9]+\.txt$');
DO $x$ DECLARE d text := pg_catalog.pg_get_functiondef('public.v12_admin_import_card(jsonb)'::regprocedure); n text; BEGIN
  n := pg_catalog.replace(d, '^(misol|patati|yara)carta', '^[a-z0-9_]{3,30}carta');
  n := pg_catalog.replace(n, 'nullif(v_card->>''password_hint'','''')', 'coalesce(v_card->>''password_hint'','''')');
  IF n <> d THEN EXECUTE n; END IF;
END $x$;

-- Quem viu o Why Now: a função que registra já esperava estas colunas, mas elas nunca foram criadas e nenhuma visualização era guardada.
ALTER TABLE public.story_views ADD COLUMN IF NOT EXISTS last_viewed_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.story_views ADD COLUMN IF NOT EXISTS view_count integer NOT NULL DEFAULT 1;

-- Jogo da Velha: o convite usava um cálculo que o banco não tem para esse tipo de número e sempre falhava.
DO $$ DECLARE d text; BEGIN
  SELECT pg_get_functiondef('public.v25_ttt_invite(uuid)'::regprocedure) INTO d;
  IF strpos(d, 'max(CASE WHEN user_id<>actor THEN user_id END)') > 0 THEN
    EXECUTE replace(d, 'max(CASE WHEN user_id<>actor THEN user_id END)', '(pg_catalog.array_agg(user_id) FILTER (WHERE user_id<>actor))[1]');
  END IF;
EXCEPTION WHEN undefined_function THEN NULL; END $$;

-- Bloqueios: cada pessoa lê a própria lista; quem foi bloqueado não descobre.
GRANT SELECT ON public.chat_user_blocks TO authenticated;
DROP POLICY IF EXISTS v60_meus_bloqueios ON public.chat_user_blocks;
CREATE POLICY v60_meus_bloqueios ON public.chat_user_blocks FOR SELECT TO authenticated USING (user_id = (SELECT public.looply_legacy_uid()));

-- O histórico do @ só muda pela função acima.
DO $$ DECLARE f regprocedure; BEGIN
  SELECT t.tgfoid::regprocedure INTO f FROM pg_trigger t WHERE t.tgrelid = 'public.profiles'::regclass AND t.tgname = 'profiles_prevent_username_change';
  IF f IS NOT NULL THEN
    EXECUTE 'DROP TRIGGER profiles_prevent_username_change ON public.profiles';
    EXECUTE 'CREATE TRIGGER profiles_prevent_username_change BEFORE UPDATE OF username ON public.profiles FOR EACH ROW WHEN (current_setting(''looply.username_change'', true) IS DISTINCT FROM OLD.id::text) EXECUTE FUNCTION ' || f::regproc || '()';
  END IF;
END $$;
