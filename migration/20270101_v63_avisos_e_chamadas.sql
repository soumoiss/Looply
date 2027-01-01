-- v63: avisos em qualquer aparelho (celular, iPhone e computador), escolha do que avisar e chamadas em grupo. Só acrescenta; nada é apagado.

-- preferências de cada pessoa
CREATE TABLE IF NOT EXISTS public.looply_push_prefs (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  desligados text[] NOT NULL DEFAULT '{}',
  quieto_de smallint CHECK (quieto_de BETWEEN 0 AND 1439), quieto_ate smallint CHECK (quieto_ate BETWEEN 0 AND 1439),
  teste_em timestamptz, updated_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.looply_push_prefs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.looply_push_prefs FROM PUBLIC, anonymous, authenticated;

-- aparelhos que recebem: aplicativo Android e navegadores
CREATE OR REPLACE VIEW public.looply_push_alvos WITH (security_invoker = false) AS
  SELECT t.id, t.user_id, t.fcm_token, 'android'::text AS tipo FROM public.android_fcm_tokens t
  UNION ALL
  SELECT s.id, s.user_id, pg_catalog.jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)::text, 'web'::text FROM public.push_subscriptions s;
REVOKE ALL ON public.looply_push_alvos FROM PUBLIC, anonymous, authenticated;

CREATE OR REPLACE FUNCTION public.v63_push_registra(p_endpoint text, p_p256dh text, p_auth text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid();
BEGIN
  IF eu IS NULL THEN RAISE EXCEPTION 'login_required' USING ERRCODE = '42501'; END IF;
  IF p_endpoint IS NULL OR pg_catalog.length(p_endpoint) > 1200 OR p_endpoint !~ '^https://([a-z0-9-]+\.)*(googleapis\.com|push\.apple\.com|mozilla\.com|mozaws\.net|windows\.com|microsoft\.com)/' OR p_p256dh !~ '^[A-Za-z0-9_-]{80,100}$' OR p_auth !~ '^[A-Za-z0-9_-]{20,30}$' THEN RAISE EXCEPTION 'invalid_subscription' USING ERRCODE = '22023'; END IF;
  -- o mesmo navegador passa a avisar quem está usando agora
  UPDATE public.push_subscriptions SET user_id = eu, p256dh = p_p256dh, auth = p_auth, updated_at = pg_catalog.now() WHERE endpoint = p_endpoint AND user_id <> eu AND NOT EXISTS (SELECT 1 FROM public.push_subscriptions x WHERE x.endpoint = p_endpoint AND x.user_id = eu);
  INSERT INTO public.push_subscriptions (user_id, endpoint, p256dh, auth) VALUES (eu, p_endpoint, p_p256dh, p_auth)
    ON CONFLICT (user_id, endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, updated_at = pg_catalog.now();
  RETURN true;
END $function$;
CREATE OR REPLACE FUNCTION public.v63_push_sai(p_endpoint text) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $function$
  WITH x AS (DELETE FROM public.push_subscriptions WHERE endpoint = p_endpoint AND user_id = public.looply_legacy_uid() RETURNING 1) SELECT EXISTS (SELECT 1 FROM x) $function$;
-- navegador ou Google dizem que o endereço não existe mais: o serviço de avisos tira da lista (o aparelho se registra de novo ao abrir)
CREATE OR REPLACE FUNCTION public.v63_push_morto(p_id uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $function$
  WITH x AS (DELETE FROM public.push_subscriptions WHERE id = p_id RETURNING 1), y AS (DELETE FROM public.android_fcm_tokens WHERE id = p_id RETURNING 1) SELECT EXISTS (SELECT 1 FROM x) OR EXISTS (SELECT 1 FROM y) $function$;

CREATE OR REPLACE FUNCTION public.v63_push_prefs(p_desligados text[] DEFAULT NULL, p_de integer DEFAULT NULL, p_ate integer DEFAULT NULL, p_teste boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); r public.looply_push_prefs;
BEGIN
  IF eu IS NULL THEN RAISE EXCEPTION 'login_required' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.looply_push_prefs (user_id) VALUES (eu) ON CONFLICT DO NOTHING;
  IF p_desligados IS NOT NULL THEN
    UPDATE public.looply_push_prefs SET desligados = ARRAY(SELECT DISTINCT x FROM pg_catalog.unnest(p_desligados) x WHERE x IN ('mensagens','chamadas','whynow','cartas','posts','curtidas','galeria','musica','jogos')), quieto_de = p_de, quieto_ate = p_ate, updated_at = pg_catalog.now() WHERE user_id = eu;
  END IF;
  IF p_teste THEN UPDATE public.looply_push_prefs SET teste_em = pg_catalog.now() WHERE user_id = eu AND (teste_em IS NULL OR teste_em < pg_catalog.now() - interval '8 seconds'); END IF;
  SELECT * INTO r FROM public.looply_push_prefs WHERE user_id = eu;
  RETURN pg_catalog.jsonb_build_object('desligados', r.desligados, 'de', r.quieto_de, 'ate', r.quieto_ate, 'android', (SELECT count(*) FROM public.android_fcm_tokens t WHERE t.user_id = eu), 'web', (SELECT count(*) FROM public.push_subscriptions t WHERE t.user_id = eu));
END $function$;

-- quem está na chamada agora
CREATE TABLE IF NOT EXISTS public.looply_call_presence (
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE, call_id uuid NOT NULL, user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('audio','video')), estado jsonb NOT NULL DEFAULT '{}', entrada bigint NOT NULL DEFAULT 0, joined_at timestamptz NOT NULL DEFAULT now(), seen_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (conversation_id, call_id, user_id));
CREATE INDEX IF NOT EXISTS looply_call_presence_viva ON public.looply_call_presence (seen_at);
ALTER TABLE public.looply_call_presence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.looply_call_presence FROM PUBLIC, anonymous, authenticated;

CREATE OR REPLACE FUNCTION public.v63_previa_chat(p_event_id uuid, p_token_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$ SELECT LEFT(regexp_replace(btrim(COALESCE(n.preview,'')),'[[:cntrl:]]+',' ','g'),120)
 FROM public.chat_notifications n
 JOIN public.looply_push_alvos t ON t.id=p_token_id AND t.user_id=n.user_id
 WHERE n.id=p_event_id
 LIMIT 1 $function$;
CREATE OR REPLACE FUNCTION public.v63_previa_comentario(p_event_id uuid, p_token_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$ SELECT LEFT(regexp_replace(btrim(c.body),'[[:cntrl:]]+',' ','g'),120)
 FROM public.comments c
 JOIN public.posts p ON p.id=c.post_id
 JOIN public.looply_push_alvos t ON t.id=p_token_id
 LEFT JOIN public.comments parent ON parent.id=c.parent_comment_id AND parent.post_id=c.post_id
 WHERE c.id=p_event_id AND t.user_id<>c.author_id
   AND (t.user_id=p.author_id OR t.user_id=parent.author_id)
   AND (
     p.visibility='public' OR p.author_id=t.user_id OR
     EXISTS(SELECT 1 FROM public.post_recipients pr
       WHERE pr.post_id=p.id AND pr.recipient_id=t.user_id)
   )
 LIMIT 1 $function$;

-- tudo que pode virar aviso, por aparelho
CREATE OR REPLACE FUNCTION public.v63_push_atividade()
 RETURNS TABLE(source text, event_id uuid, kind text, resource_id uuid, conversation_id uuid, token_id uuid, fcm_token text, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  -- New visible posts: public to members, selected to explicit recipients.
  SELECT 'feed'::text,p.id,'post'::text,p.id,NULL::uuid,
         t.id,t.fcm_token,p.created_at
    FROM public.posts p
    JOIN public.looply_push_alvos t ON t.user_id<>p.author_id
   WHERE p.created_at>now()-interval '2 hours'
     AND (p.visibility='public' OR (p.visibility='selected' AND EXISTS
       (SELECT 1 FROM public.post_recipients r WHERE r.post_id=p.id AND r.recipient_id=t.user_id)))
  UNION ALL
  -- Comments on my post, or responses to a comment I authored.
  SELECT 'feed-comment',c.id,'comment',c.post_id,NULL::uuid,
         t.id,t.fcm_token,c.created_at
    FROM public.comments c
    JOIN public.posts p ON p.id=c.post_id
    JOIN public.looply_push_alvos t ON t.user_id<>c.author_id
   WHERE c.created_at>now()-interval '2 hours'
     AND (t.user_id=p.author_id OR EXISTS
       (SELECT 1 FROM public.comments parent
        WHERE parent.id=c.parent_comment_id AND parent.author_id=t.user_id))
     AND (p.visibility='public' OR p.author_id=t.user_id OR
       EXISTS (SELECT 1 FROM public.post_recipients pr WHERE pr.post_id=p.id AND pr.recipient_id=t.user_id))
  UNION ALL
  -- New media is eligible only when actually published and accessible.
  SELECT 'gallery',m.id,'gallery',m.id,NULL::uuid,
         t.id,t.fcm_token,m.created_at
    FROM public.community_gallery_media m
    JOIN public.looply_push_alvos t ON t.user_id<>m.owner_id
   WHERE m.created_at>now()-interval '2 hours'
     AND m.publication_state='published' AND m.private_owner_id IS NULL
     AND (m.visibility='members' OR EXISTS
       (SELECT 1 FROM public.gallery_media_viewers v
        WHERE v.media_id=m.id AND v.user_id=t.user_id))
  UNION ALL
  -- Gallery comments alert their owner and explicitly addressed recipients.
  SELECT 'gallery-comment',c.id,'gallery_comment',m.id,NULL::uuid,
         t.id,t.fcm_token,c.created_at
    FROM public.community_gallery_comments c
    JOIN public.community_gallery_media m ON m.id=c.media_id
    JOIN public.looply_push_alvos t ON t.user_id<>c.author_id
   WHERE c.created_at>now()-interval '2 hours'
     AND m.publication_state='published'
     AND (m.owner_id=t.user_id OR
       (m.private_owner_id IS NULL AND
        (m.visibility='members' OR EXISTS
          (SELECT 1 FROM public.gallery_media_viewers v
           WHERE v.media_id=m.id AND v.user_id=t.user_id))
        AND EXISTS
          (SELECT 1 FROM public.community_gallery_comment_recipients r
           WHERE r.comment_id=c.id AND r.user_id=t.user_id)))
  UNION ALL
  -- Tags/mentions in the feed.
  SELECT 'post-mention',
         md5('pm:'||pm.post_id::text||':'||pm.person_id::text)::uuid,
         'mention',p.id,NULL::uuid,t.id,t.fcm_token,pm.created_at
    FROM public.post_mentions pm JOIN public.posts p ON p.id=pm.post_id
    JOIN public.looply_push_alvos t ON t.user_id=pm.person_id
   WHERE pm.created_at>now()-interval '2 hours' AND pm.person_id<>p.author_id
     AND (p.visibility='public' OR EXISTS
       (SELECT 1 FROM public.post_recipients r WHERE r.post_id=p.id AND r.recipient_id=pm.person_id))
  UNION ALL
  -- Story mentions remain restricted to the story's visibility.
  SELECT 'story-mention',m.id,'story_mention',s.id,NULL::uuid,
         t.id,t.fcm_token,m.created_at
    FROM public.story_mentions m JOIN public.stories s ON s.id=m.story_id
    JOIN public.looply_push_alvos t ON t.user_id=m.mentioned_user_id
   WHERE m.created_at>now()-interval '2 hours' AND m.mentioned_user_id<>s.author_id
     AND (s.visibility='public' OR EXISTS
       (SELECT 1 FROM public.story_recipients r WHERE r.story_id=s.id AND r.recipient_id=t.user_id))
  UNION ALL
  SELECT 'gallery-mention',
         md5('gcm:'||g.source||':'||g.comment_id::text||':'||g.person_id::text)::uuid,
         'gallery_mention',c.media_id,NULL::uuid,t.id,t.fcm_token,g.created_at
    FROM public.gallery_comment_mentions g
    JOIN public.community_gallery_comments c ON c.id=g.comment_id AND g.source='community'
    JOIN public.community_gallery_media m ON m.id=c.media_id
    JOIN public.looply_push_alvos t ON t.user_id=g.person_id
   WHERE g.created_at>now()-interval '2 hours' AND g.person_id<>c.author_id
     AND m.publication_state='published' AND m.private_owner_id IS NULL
     AND (m.visibility='members' OR EXISTS
       (SELECT 1 FROM public.gallery_media_viewers v WHERE v.media_id=m.id AND v.user_id=t.user_id))
  UNION ALL
  SELECT 'gallery-tag',
         md5('gmt:'||g.source||':'||g.media_id::text||':'||g.person_id::text)::uuid,
         'gallery_mention',m.id,NULL::uuid,t.id,t.fcm_token,g.created_at
    FROM public.gallery_media_people g
    JOIN public.community_gallery_media m ON m.id=g.media_id AND g.source='community'
    JOIN public.looply_push_alvos t ON t.user_id=g.person_id
   WHERE g.created_at>now()-interval '2 hours' AND g.person_id<>m.owner_id
     AND m.publication_state='published' AND m.private_owner_id IS NULL
     AND (m.visibility='members' OR EXISTS
       (SELECT 1 FROM public.gallery_media_viewers v WHERE v.media_id=m.id AND v.user_id=t.user_id))
  UNION ALL
  -- Likes target only the owner; no content excerpts are sent to FCM.
  SELECT 'post-like',md5('pl:'||l.post_id::text||':'||l.user_id::text)::uuid,
         'like',p.id,NULL::uuid,t.id,t.fcm_token,l.created_at
    FROM public.post_likes l JOIN public.posts p ON p.id=l.post_id
    JOIN public.looply_push_alvos t ON t.user_id=p.author_id AND t.user_id<>l.user_id
   WHERE l.created_at>now()-interval '2 hours'
  UNION ALL
  SELECT 'story-like',md5('sl:'||l.story_id::text||':'||l.user_id::text)::uuid,
         'story_like',s.id,NULL::uuid,t.id,t.fcm_token,l.created_at
    FROM public.story_likes l JOIN public.stories s ON s.id=l.story_id
    JOIN public.looply_push_alvos t ON t.user_id=s.author_id AND t.user_id<>l.user_id
   WHERE l.created_at>now()-interval '2 hours'
  UNION ALL
  SELECT 'gallery-like',md5('gl:'||l.media_id::text||':'||l.user_id::text)::uuid,
         'gallery_like',m.id,NULL::uuid,t.id,t.fcm_token,l.created_at
    FROM public.community_gallery_media_likes l
    JOIN public.community_gallery_media m ON m.id=l.media_id
    JOIN public.looply_push_alvos t ON t.user_id=m.owner_id AND t.user_id<>l.user_id
   WHERE l.created_at>now()-interval '2 hours' AND m.publication_state='published'
  UNION ALL
  -- Community letters are private. Only the actual recipient is notified.
  SELECT 'community-letter',l.id,'letter',l.id,NULL::uuid,
         t.id,t.fcm_token,l.created_at
    FROM public.community_letters l
    JOIN public.looply_push_alvos t ON t.user_id=l.recipient_id AND t.user_id<>l.sender_id
   WHERE l.created_at>now()-interval '2 hours'
     AND NOT EXISTS (SELECT 1 FROM public.letter_event_notifications n
       WHERE n.letter_id=l.id AND n.recipient_id=t.user_id AND n.event_type='new_received')
  UNION ALL
  SELECT 'music-dedication',d.id,'dedication',d.id,NULL::uuid,
         t.id,t.fcm_token,d.created_at
    FROM public.music_dedications d
    JOIN public.looply_push_alvos t ON t.user_id=d.recipient_id AND t.user_id<>d.sender_id
   WHERE d.created_at>now()-interval '2 hours'
  UNION ALL
  -- Comments on dedicated music remain visible only to the original
  -- sender/recipient, never to arbitrary listeners or devices.
  SELECT 'music-comment',c.id,'dedication',d.id,NULL::uuid,
         t.id,t.fcm_token,c.created_at
    FROM public.music_comments c JOIN public.music_dedications d ON d.id=c.dedication_id
    JOIN public.looply_push_alvos t
      ON t.user_id<>c.author_id AND (t.user_id=d.sender_id OR t.user_id=d.recipient_id)
   WHERE c.created_at>now()-interval '2 hours'
  UNION ALL
  SELECT 'music-page-comment',c.id,'dedication',NULL::uuid,NULL::uuid,
         t.id,t.fcm_token,c.created_at
    FROM public.music_page_comments c
    JOIN public.looply_push_alvos t ON t.user_id=c.recipient_id AND t.user_id<>c.author_id
   WHERE c.created_at>now()-interval '2 hours'
  UNION ALL
  SELECT 'music-admin-comment',c.id,'dedication',NULL::uuid,NULL::uuid,
         t.id,t.fcm_token,c.created_at
    FROM public.admin_music_track_comments c
    JOIN public.looply_push_alvos t ON t.user_id=c.recipient_id AND t.user_id<>c.author_id
   WHERE c.created_at>now()-interval '2 hours'
  UNION ALL
  -- Historical gallery comments and tags: respect the archived visibility.
  SELECT 'archive-gallery-comment',c.id,'gallery_comment',c.media_id,NULL::uuid,
         t.id,t.fcm_token,c.created_at
    FROM public.archive_media_comments c
    JOIN public.archive_media m ON m.id=c.media_id
    JOIN public.archive_media_comment_recipients r ON r.comment_id=c.id
    JOIN public.looply_push_alvos t ON t.user_id=r.user_id AND t.user_id<>c.author_id
   WHERE c.created_at>now()-interval '2 hours'
     AND (m.visibility='members' OR EXISTS
       (SELECT 1 FROM public.archive_media_recipients v
        WHERE v.media_id=m.id AND v.user_id=t.user_id))
  UNION ALL
  SELECT 'archive-gallery-mention',
         md5('agm:'||g.comment_id::text||':'||g.person_id::text)::uuid,
         'gallery_mention',c.media_id,NULL::uuid,t.id,t.fcm_token,g.created_at
    FROM public.gallery_comment_mentions g
    JOIN public.archive_media_comments c ON c.id=g.comment_id AND g.source='archive'
    JOIN public.archive_media m ON m.id=c.media_id
    JOIN public.looply_push_alvos t ON t.user_id=g.person_id AND t.user_id<>c.author_id
   WHERE g.created_at>now()-interval '2 hours'
     AND (m.visibility='members' OR EXISTS
       (SELECT 1 FROM public.archive_media_recipients v
        WHERE v.media_id=m.id AND v.user_id=t.user_id))
  UNION ALL
  -- A closed Android app has no JS subscription. Only genuine call offers
  -- from conversation participants are candidates for high priority FCM.
  SELECT 'incoming-call',md5('cs:'||c.id::text)::uuid,'call',
         c.conversation_id,c.conversation_id,
         t.id,t.fcm_token,c.created_at
    FROM looply_migration.call_signal_events c
    JOIN public.conversation_participants cp ON cp.conversation_id=c.conversation_id
    JOIN public.looply_push_alvos t ON t.user_id=cp.user_id AND t.user_id<>c.sender_id
   WHERE c.kind='signal' AND c.payload->>'type' IN ('offer','ring')
     AND c.created_at>now()-interval '90 seconds'
     AND (c.expires_at IS NULL OR c.expires_at>now())
  UNION ALL
  -- Why Now publicado só para algumas pessoas
  SELECT 'story',md5('sr:'||s.id::text||':'||r.recipient_id::text)::uuid,'story',s.id,NULL::uuid,t.id,t.fcm_token,s.created_at
    FROM public.stories s JOIN public.story_recipients r ON r.story_id=s.id
    JOIN public.looply_push_alvos t ON t.user_id=r.recipient_id AND t.user_id<>s.author_id
   WHERE s.created_at>now()-interval '2 hours' AND s.visibility<>'public'
  UNION ALL
  SELECT 'follow',md5('fo:'||f.follower_id::text||':'||f.following_id::text)::uuid,'follow',f.follower_id,NULL::uuid,t.id,t.fcm_token,f.created_at
    FROM public.follows f JOIN public.looply_push_alvos t ON t.user_id=f.following_id
   WHERE f.created_at>now()-interval '2 hours'
  UNION ALL
  SELECT 'jogo',md5('gi:'||i.game_id::text||':'||i.user_id::text||':'||i.created_at::text)::uuid,'game',i.game_id,g.conversation_id,t.id,t.fcm_token,i.created_at
    FROM public.looply_gartic_invites i JOIN public.looply_gartic_games g ON g.id=i.game_id JOIN public.looply_push_alvos t ON t.user_id=i.user_id
   WHERE i.status='pending' AND i.expires_at>now() AND i.created_at>now()-interval '30 minutes'
  UNION ALL
  SELECT 'teste',md5('t:'||p.user_id::text||':'||p.teste_em::text)::uuid,'teste',p.user_id,NULL::uuid,t.id,t.fcm_token,p.teste_em
    FROM public.looply_push_prefs p JOIN public.looply_push_alvos t ON t.user_id=p.user_id
   WHERE p.teste_em>now()-interval '2 minutes'
$function$;

-- já com nome de quem fez, prévia e o que a pessoa escolheu receber
CREATE OR REPLACE FUNCTION public.v63_push_candidatos() RETURNS TABLE(source text, event_id uuid, kind text, resource_id uuid, conversation_id uuid, token_id uuid, fcm_token text, created_at timestamptz, actor_name text, call_mode text, tipo text, actor_id uuid, message_preview text, sala text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
 WITH base AS (SELECT e.*, al.user_id AS para, al.tipo AS tipo_alvo,
   CASE WHEN e.source='chat' THEN 'mensagens' WHEN e.source='incoming-call' THEN 'chamadas' WHEN e.source IN ('story','story-mention') THEN 'whynow' WHEN e.source IN ('letter','community-letter') THEN 'cartas' WHEN e.source IN ('feed','post-mention') THEN 'posts'
        WHEN e.source IN ('gallery','gallery-tag','gallery-mention','archive-gallery-mention') THEN 'galeria' WHEN e.source LIKE 'music%' THEN 'musica' WHEN e.source='jogo' THEN 'jogos' WHEN e.source IN ('teste','admin_event') OR e.kind='admin_broadcast' THEN NULL ELSE 'curtidas' END AS grupo
  FROM (

    SELECT v.source,v.event_id,v.kind,v.resource_id,v.conversation_id,
           v.token_id,v.fcm_token,v.created_at
    FROM public.v63_push_atividade() v
    UNION ALL
    SELECT 'admin_event',n.id,n.kind,n.resource_id,NULL::uuid,t.id,t.fcm_token,n.created_at
    FROM public.looply_admin_activity_notifications n
    JOIN public.looply_push_alvos t ON t.user_id=n.admin_id
    UNION ALL
    SELECT 'activity',n.id,n.kind,n.resource_id,NULL::uuid,t.id,t.fcm_token,n.created_at
    FROM public.notifications n
    JOIN public.looply_push_alvos t ON t.user_id=n.recipient_id
    WHERE n.kind NOT IN ('comment','reply','story_mention')
    UNION ALL
    SELECT 'chat',n.id,
       CASE WHEN EXISTS(SELECT 1 FROM public.chat_media cm
              WHERE cm.message_id=n.message_id AND cm.mime_type LIKE 'audio/%')
            THEN 'voice' ELSE n.kind END,
       n.message_id,n.conversation_id,t.id,t.fcm_token,n.created_at
    FROM public.chat_notifications n
    JOIN public.looply_push_alvos t ON t.user_id=n.user_id
    UNION ALL
    SELECT 'letter',n.id,'letter',n.letter_id,NULL::uuid,t.id,t.fcm_token,n.created_at
    FROM public.letter_event_notifications n
    JOIN public.looply_push_alvos t ON t.user_id=n.recipient_id
    WHERE n.event_type='new_received'
    UNION ALL
    SELECT 'story',n.id,'story',n.story_id,NULL::uuid,t.id,t.fcm_token,n.created_at
    FROM public.android_fcm_story_events n
    JOIN public.looply_push_alvos t ON t.user_id=n.recipient_id
  ) e JOIN public.looply_push_alvos al ON al.id=e.token_id WHERE e.created_at > pg_catalog.now() - interval '2 hours')
 SELECT e.source,e.event_id,e.kind,e.resource_id,e.conversation_id,e.token_id,e.fcm_token,e.created_at,
        LEFT(COALESCE(NULLIF(BTRIM(p.display_name),''),NULLIF(BTRIM(p.username),''),'Alguém'),64),
        CASE WHEN e.source='incoming-call' AND c.payload->>'mode' IN ('video','audio') THEN c.payload->>'mode' END,
        e.tipo_alvo, a.actor_id,
        CASE WHEN e.source='chat' THEN public.v63_previa_chat(e.event_id,e.token_id) WHEN e.source='feed-comment' THEN public.v63_previa_comentario(e.event_id,e.token_id)
             WHEN e.source='activity' THEN (SELECT LEFT(n.preview,160) FROM public.notifications n WHERE n.id=e.event_id)
             WHEN e.source IN ('letter','community-letter') THEN (SELECT LEFT(l.subject,80) FROM public.community_letters l WHERE l.id=e.resource_id)
             WHEN e.source='music-dedication' THEN (SELECT LEFT(pg_catalog.concat_ws(' · ',NULLIF(d.title,''),NULLIF(d.artist,'')),90) FROM public.music_dedications d WHERE d.id=e.event_id) END,
        CASE WHEN e.source IN ('chat','incoming-call') THEN (SELECT LEFT(s.subject,48) FROM public.conversations s WHERE s.id=e.conversation_id AND s.kind='group') END
 FROM base e
 LEFT JOIN LATERAL (
   SELECT CASE e.source
      WHEN 'activity' THEN (SELECT n.actor_id FROM public.notifications n WHERE n.id=e.event_id)
      WHEN 'admin_event' THEN (SELECT n.actor_id FROM public.looply_admin_activity_notifications n WHERE n.id=e.event_id)
      WHEN 'chat' THEN (SELECT m.sender_id FROM public.chat_messages m WHERE m.id=e.resource_id)
      WHEN 'letter' THEN (SELECT l.sender_id FROM public.letter_event_notifications l WHERE l.id=e.event_id)
      WHEN 'story' THEN (SELECT s.author_id FROM public.stories s WHERE s.id=e.resource_id)
      WHEN 'feed' THEN (SELECT p.author_id FROM public.posts p WHERE p.id=e.resource_id)
      WHEN 'post-mention' THEN (SELECT p.author_id FROM public.posts p WHERE p.id=e.resource_id)
      WHEN 'feed-comment' THEN (SELECT cm.author_id FROM public.comments cm WHERE cm.id=e.event_id)
      WHEN 'gallery' THEN (SELECT gm.owner_id FROM public.community_gallery_media gm WHERE gm.id=e.resource_id)
      WHEN 'gallery-comment' THEN (SELECT gc.author_id FROM public.community_gallery_comments gc WHERE gc.id=e.event_id)
      WHEN 'gallery-mention' THEN (SELECT gc.author_id FROM public.gallery_comment_mentions gm JOIN public.community_gallery_comments gc ON gc.id=gm.comment_id WHERE gm.source='community' AND md5('gcm:'||gm.source||':'||gm.comment_id::text||':'||gm.person_id::text)::uuid=e.event_id LIMIT 1)
      WHEN 'gallery-tag' THEN (SELECT gp.created_by FROM public.gallery_media_people gp WHERE gp.source='community' AND md5('gmt:'||gp.source||':'||gp.media_id::text||':'||gp.person_id::text)::uuid=e.event_id LIMIT 1)
      WHEN 'story-mention' THEN (SELECT sm.mentioned_by FROM public.story_mentions sm WHERE sm.id=e.event_id)
      WHEN 'community-letter' THEN (SELECT cl.sender_id FROM public.community_letters cl WHERE cl.id=e.event_id)
      WHEN 'music-dedication' THEN (SELECT d.sender_id FROM public.music_dedications d WHERE d.id=e.event_id)
      WHEN 'music-comment' THEN (SELECT mc.author_id FROM public.music_comments mc WHERE mc.id=e.event_id)
      WHEN 'music-page-comment' THEN (SELECT mc.author_id FROM public.music_page_comments mc WHERE mc.id=e.event_id)
      WHEN 'music-admin-comment' THEN (SELECT mc.author_id FROM public.admin_music_track_comments mc WHERE mc.id=e.event_id)
      WHEN 'archive-gallery-comment' THEN (SELECT ac.author_id FROM public.archive_media_comments ac WHERE ac.id=e.event_id)
      WHEN 'incoming-call' THEN (SELECT cs.sender_id FROM looply_migration.call_signal_events cs WHERE md5('cs:'||cs.id::text)::uuid=e.event_id LIMIT 1)
      WHEN 'post-like' THEN (SELECT l.user_id FROM public.post_likes l WHERE md5('pl:'||l.post_id::text||':'||l.user_id::text)::uuid=e.event_id LIMIT 1)
      WHEN 'story-like' THEN (SELECT l.user_id FROM public.story_likes l WHERE md5('sl:'||l.story_id::text||':'||l.user_id::text)::uuid=e.event_id LIMIT 1)
      WHEN 'gallery-like' THEN (SELECT l.user_id FROM public.community_gallery_media_likes l WHERE md5('gl:'||l.media_id::text||':'||l.user_id::text)::uuid=e.event_id LIMIT 1)
      WHEN 'follow' THEN e.resource_id
      WHEN 'jogo' THEN (SELECT i.invited_by FROM public.looply_gartic_invites i WHERE i.game_id=e.resource_id AND i.user_id=(SELECT a.user_id FROM public.looply_push_alvos a WHERE a.id=e.token_id LIMIT 1) LIMIT 1)
      ELSE NULL::uuid
   END AS actor_id
 ) a ON true
 LEFT JOIN public.profiles p ON p.id=a.actor_id
 LEFT JOIN looply_migration.call_signal_events c ON e.source='incoming-call' AND md5('cs:'||c.id::text)::uuid=e.event_id
 LEFT JOIN public.looply_push_prefs f ON f.user_id=e.para
 CROSS JOIN (SELECT (EXTRACT(hour FROM x.t)*60+EXTRACT(minute FROM x.t))::int AS m FROM (SELECT pg_catalog.now() AT TIME ZONE 'America/Fortaleza' AS t) x) h
 WHERE (e.grupo IS NULL OR f.user_id IS NULL OR NOT (e.grupo = ANY (f.desligados)))
   AND (e.source IN ('incoming-call','teste') OR f.quieto_de IS NULL OR f.quieto_ate IS NULL OR f.quieto_de = f.quieto_ate OR NOT (CASE WHEN f.quieto_de < f.quieto_ate THEN h.m >= f.quieto_de AND h.m < f.quieto_ate ELSE h.m >= f.quieto_de OR h.m < f.quieto_ate END))
   AND (e.source NOT IN ('chat') OR NOT EXISTS (SELECT 1 FROM public.chat_ultra_preferences x WHERE x.user_id=e.para AND x.conversation_id=e.conversation_id AND x.is_muted))
   AND (e.source <> 'incoming-call' OR NOT EXISTS (SELECT 1 FROM public.looply_call_presence v WHERE v.conversation_id=e.conversation_id AND v.user_id=e.para AND v.seen_at > pg_catalog.now() - interval '40 seconds'))
$function$;

-- ---------- chamadas em grupo (cada aparelho fala direto com os outros) ----------
CREATE OR REPLACE FUNCTION public.v63_call_envia(p_conversation_id uuid, p_payload jsonb) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); v bigint; t text := coalesce(p_payload->>'type', '');
BEGIN
  IF eu IS NULL OR NOT public.v3_is_conversation_member(p_conversation_id) THEN RAISE EXCEPTION 'conversation_membership_required' USING ERRCODE = '42501'; END IF;
  IF pg_catalog.jsonb_typeof(p_payload) <> 'object' OR pg_catalog.octet_length(p_payload::text) > 24000 OR t NOT IN ('ring','join','leave','offer','answer','ice','hangup','decline') OR coalesce(p_payload->>'callId','') !~ '^[0-9a-f-]{36}$' THEN RAISE EXCEPTION 'invalid_call_signal' USING ERRCODE = '22023'; END IF;
  IF t IN ('ring','join') AND NOT public.v47_feature_enabled('calls') THEN RAISE EXCEPTION 'looply_feature_disabled:calls' USING ERRCODE = '42501'; END IF;
  IF (SELECT count(*) FROM looply_migration.call_signal_events e WHERE e.sender_id = eu AND e.created_at > pg_catalog.clock_timestamp() - interval '1 second') >= 40 THEN RAISE EXCEPTION 'call_signal_rate_limited' USING ERRCODE = '22023'; END IF;
  INSERT INTO looply_migration.call_signal_events (conversation_id, sender_id, kind, payload) VALUES (p_conversation_id, eu, 'signal', p_payload || pg_catalog.jsonb_build_object('grupo', true)) RETURNING id INTO v;
  RETURN v;
END $function$;
CREATE OR REPLACE FUNCTION public.v63_call_lista(p_conversation_id uuid, p_call_id uuid, p_after bigint DEFAULT 0) RETURNS TABLE(id bigint, sender_id uuid, payload jsonb) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid();
BEGIN
  IF eu IS NULL OR NOT public.v3_is_conversation_member(p_conversation_id) THEN RAISE EXCEPTION 'conversation_membership_required' USING ERRCODE = '42501'; END IF;
  RETURN QUERY SELECT e.id, e.sender_id, e.payload FROM looply_migration.call_signal_events e WHERE e.conversation_id = p_conversation_id AND e.id > p_after AND e.sender_id <> eu AND e.expires_at > pg_catalog.clock_timestamp() AND e.payload->>'callId' = p_call_id::text AND (e.payload->>'to' IS NULL OR e.payload->>'to' = eu::text) ORDER BY e.id LIMIT 120;
END $function$;
-- presença: entra, renova ou sai, e devolve quem está
CREATE OR REPLACE FUNCTION public.v63_call_presenca(p_conversation_id uuid, p_call_id uuid, p_mode text, p_estado jsonb DEFAULT '{}', p_sai boolean DEFAULT false, p_entrada bigint DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid();
BEGIN
  IF eu IS NULL OR NOT public.v3_is_conversation_member(p_conversation_id) THEN RAISE EXCEPTION 'conversation_membership_required' USING ERRCODE = '42501'; END IF;
  IF p_sai THEN DELETE FROM public.looply_call_presence WHERE conversation_id = p_conversation_id AND call_id = p_call_id AND user_id = eu;
  ELSE INSERT INTO public.looply_call_presence (conversation_id, call_id, user_id, mode, estado, entrada) VALUES (p_conversation_id, p_call_id, eu, CASE WHEN p_mode = 'video' THEN 'video' ELSE 'audio' END, coalesce(p_estado, '{}'), coalesce(p_entrada, 0))
    ON CONFLICT (conversation_id, call_id, user_id) DO UPDATE SET estado = EXCLUDED.estado, mode = EXCLUDED.mode, seen_at = pg_catalog.now(), entrada = CASE WHEN p_entrada IS NULL THEN looply_call_presence.entrada ELSE p_entrada END; END IF;
  RETURN (SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('u', x.user_id, 'e', x.estado, 'n', x.entrada) ORDER BY x.joined_at), '[]'::jsonb) FROM public.looply_call_presence x WHERE x.conversation_id = p_conversation_id AND x.call_id = p_call_id AND x.seen_at > pg_catalog.now() - interval '40 seconds');
END $function$;
CREATE OR REPLACE FUNCTION public.v63_call_ativas() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT coalesce(pg_catalog.jsonb_agg(z), '[]'::jsonb) FROM (SELECT x.conversation_id AS c, x.call_id AS id, pg_catalog.max(x.mode) AS modo, pg_catalog.min(x.joined_at) AS em, pg_catalog.jsonb_agg(x.user_id ORDER BY x.joined_at) AS quem
    FROM public.looply_call_presence x JOIN public.conversation_participants m ON m.conversation_id = x.conversation_id AND m.user_id = public.looply_legacy_uid() WHERE x.seen_at > pg_catalog.now() - interval '40 seconds' GROUP BY 1, 2) z $function$;
-- quem está chamando: conversas de dois e grupos
CREATE OR REPLACE FUNCTION public.v63_call_entrada(p_after bigint DEFAULT 0, p_from timestamptz DEFAULT NULL) RETURNS TABLE(id bigint, conversation_id uuid, sender_id uuid, kind text, payload jsonb, created_at timestamptz) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid();
BEGIN
  IF eu IS NULL THEN RAISE EXCEPTION 'login_required' USING ERRCODE = '42501'; END IF;
  RETURN QUERY SELECT e.id, e.conversation_id, e.sender_id, e.kind, e.payload, e.created_at FROM looply_migration.call_signal_events e JOIN public.conversation_participants m ON m.conversation_id = e.conversation_id AND m.user_id = eu JOIN public.conversations c ON c.id = e.conversation_id
    WHERE e.sender_id <> eu AND e.kind = 'signal' AND e.expires_at > pg_catalog.clock_timestamp() AND e.id > coalesce(p_after, 0) AND (p_from IS NULL OR e.created_at >= p_from)
      AND ((c.kind = 'direct' AND NOT e.payload ? 'grupo') OR (e.payload ? 'grupo' AND e.payload->>'type' IN ('ring','hangup'))) ORDER BY e.id LIMIT 80;
END $function$;
-- só quem realmente está chamando consegue tocar o celular dos outros
CREATE OR REPLACE FUNCTION public.v63_call_toca(p_conversation_id uuid) RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
  SELECT e.id FROM looply_migration.call_signal_events e WHERE auth.uid() IS NOT NULL AND e.conversation_id = p_conversation_id AND e.sender_id = public.looply_legacy_uid() AND public.v3_is_conversation_member(p_conversation_id) AND e.kind = 'signal' AND e.payload->>'type' IN ('offer','ring') AND e.payload->>'mode' IN ('audio','video')
    AND e.created_at > pg_catalog.clock_timestamp() - interval '20 seconds' AND e.expires_at > pg_catalog.clock_timestamp()
    AND NOT EXISTS (SELECT 1 FROM looply_migration.call_signal_events f WHERE f.conversation_id = e.conversation_id AND f.id > e.id AND ((e.payload->>'type' = 'offer' AND f.payload->>'type' IN ('answer','hangup','decline','failed')) OR (e.payload->>'type' = 'ring' AND f.sender_id = e.sender_id AND f.payload->>'type' = 'hangup' AND f.payload->>'callId' = e.payload->>'callId')))
  ORDER BY e.id DESC LIMIT 1 $function$;

-- permissões
DO $do$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['v63_push_registra(text,text,text)','v63_push_sai(text)','v63_push_prefs(text[],integer,integer,boolean)','v63_call_envia(uuid,jsonb)','v63_call_lista(uuid,uuid,bigint)','v63_call_presenca(uuid,uuid,text,jsonb,boolean,bigint)','v63_call_ativas()','v63_call_entrada(bigint,timestamptz)','v63_call_toca(uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC', f); EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', f); END LOOP;
  FOREACH f IN ARRAY ARRAY['v63_push_atividade()','v63_push_candidatos()','v63_previa_chat(uuid,uuid)','v63_previa_comentario(uuid,uuid)','v63_push_morto(uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC', f); EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO looply_push_relay_limited', f); END LOOP;
END $do$;
