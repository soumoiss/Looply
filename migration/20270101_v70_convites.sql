-- convite de jogo com aceitar ou recusar, em todos os jogos, com aviso no celular (só funções: nenhum dado é apagado)
CREATE OR REPLACE FUNCTION public.v65_nome(p_tipo text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$ SELECT coalesce(('{"damas":"Damas","xadrez":"Xadrez","ligue4":"Ligue 4","batalha":"Batalha naval","pontinhos":"Pontinhos","memoria":"Memória","domino":"Dominó","cores":"Uno","stop":"Stop","velha":"Jogo da Velha","gartic":"Gartic"}'::jsonb)->>p_tipo, 'jogo') $function$;
CREATE OR REPLACE FUNCTION public.v65_jogo_cria(p_conversation_id uuid, p_tipo text, p_opcoes jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); g public.looply_partidas; l integer[] := public.v65_gente(p_tipo); t text;
BEGIN
  IF eu IS NULL OR NOT public.v3_is_conversation_member(p_conversation_id) THEN RAISE EXCEPTION 'conversation_membership_required' USING ERRCODE = '42501'; END IF;
  IF NOT public.v47_feature_enabled('games') THEN RAISE EXCEPTION 'looply_feature_disabled:games' USING ERRCODE = '42501'; END IF;
  IF l IS NULL THEN RAISE EXCEPTION 'game_unknown' USING ERRCODE = '22023'; END IF;
  IF (SELECT count(*) FROM public.looply_partidas WHERE criador = eu AND created_at > pg_catalog.now() - interval '1 minute') >= 8 THEN RAISE EXCEPTION 'too_many' USING ERRCODE = '22023'; END IF;
  SELECT kind INTO t FROM public.conversations WHERE id = p_conversation_id;
  SELECT * INTO g FROM public.looply_partidas WHERE conversation_id = p_conversation_id AND tipo = p_tipo AND status IN ('aberta', 'ativa') ORDER BY updated_at DESC LIMIT 1;
  IF g.id IS NOT NULL THEN
    -- partida em andamento continua; convite recente (meu ou da outra pessoa) fica; convite meu já antigo é refeito, para avisar de novo
    IF g.status = 'ativa' AND (t = 'direct' OR g.updated_at > pg_catalog.now() - interval '30 minutes') THEN RETURN public.v65_visto(g, eu); END IF;
    IF g.status = 'aberta' AND g.created_at > pg_catalog.now() - interval '30 minutes' AND (g.criador <> eu OR pg_catalog.cardinality(g.jogadores) > 1 OR g.created_at > pg_catalog.now() - interval '1 minute') THEN RETURN public.v65_visto(g, eu); END IF;
    UPDATE public.looply_partidas SET status = 'cancelada', updated_at = pg_catalog.now() WHERE id = g.id;
  END IF;
  INSERT INTO public.looply_partidas (conversation_id, tipo, criador, jogadores, opcoes) VALUES (p_conversation_id, p_tipo, eu, ARRAY[eu], CASE WHEN pg_catalog.jsonb_typeof(p_opcoes) = 'object' AND pg_catalog.length(p_opcoes::text) < 2000 THEN p_opcoes - 'rodada' - 'recusas' ELSE '{}' END) RETURNING * INTO g;
  RETURN public.v65_visto(g, eu);
END $function$;
CREATE OR REPLACE FUNCTION public.v65_jogo_mesa(p_id uuid, p_acao text, p_opcoes jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); g public.looply_partidas; l integer[]; r uuid[]; t text;
BEGIN
  SELECT * INTO g FROM public.looply_partidas WHERE id = p_id FOR UPDATE; IF g.id IS NULL OR eu IS NULL OR NOT public.v3_is_conversation_member(g.conversation_id) THEN RAISE EXCEPTION 'game_unavailable' USING ERRCODE = '42501'; END IF; l := public.v65_gente(g.tipo);
  SELECT kind INTO t FROM public.conversations WHERE id = g.conversation_id;
  IF p_acao = 'entra' THEN IF g.status <> 'aberta' OR eu = ANY (g.jogadores) THEN RETURN public.v65_visto(g, eu); END IF; IF pg_catalog.cardinality(g.jogadores) >= l[2] THEN RAISE EXCEPTION 'game_full' USING ERRCODE = '22023'; END IF; g.jogadores := g.jogadores || eu; IF g.opcoes ? 'recusas' THEN g.opcoes := pg_catalog.jsonb_set(g.opcoes, '{recusas}', (g.opcoes->'recusas') - eu::text); END IF; IF l[2] = 2 OR t = 'direct' THEN g := public.v65_inicia(g); END IF;
  -- quem foi chamado diz que não: a dois o convite acaba; em grupo ele só some para essa pessoa
  ELSIF p_acao = 'recusa' THEN IF g.status <> 'aberta' OR eu = ANY (g.jogadores) OR coalesce(g.opcoes->'recusas', '[]') ? eu::text THEN RETURN public.v65_visto(g, eu); END IF; g.opcoes := g.opcoes || pg_catalog.jsonb_build_object('recusas', coalesce(g.opcoes->'recusas', '[]') || pg_catalog.to_jsonb(eu::text)); IF t = 'direct' THEN g.status := 'cancelada'; END IF;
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
  ELSIF p_acao = 'opcoes' THEN IF g.status <> 'aberta' OR g.criador <> eu OR pg_catalog.length(coalesce(p_opcoes, '{}')::text) > 2000 THEN RETURN public.v65_visto(g, eu); END IF; g.opcoes := g.opcoes || (coalesce(p_opcoes, '{}') - 'rodada' - 'recusas');
  ELSE RAISE EXCEPTION 'invalid_action' USING ERRCODE = '22023'; END IF;
  g.ultimo := eu; g.versao := g.versao + 1;
  UPDATE public.looply_partidas SET jogadores = g.jogadores, status = g.status, criador = g.criador, estado = g.estado, segredo = g.segredo, vez = g.vez, ultimo = g.ultimo, versao = g.versao, vencedor = g.vencedor, placar = g.placar, opcoes = g.opcoes, updated_at = pg_catalog.now() WHERE id = g.id;
  RETURN public.v65_visto(g, eu);
END $function$;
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
  SELECT 'jogo',md5('gi:'||i.game_id::text||':'||i.user_id::text||':'||i.updated_at::text)::uuid,'game',i.game_id,g.conversation_id,t.id,t.fcm_token,i.updated_at
    FROM public.looply_gartic_invites i JOIN public.looply_gartic_games g ON g.id=i.game_id JOIN public.looply_push_alvos t ON t.user_id=i.user_id
   WHERE i.status='pending' AND g.status='waiting' AND i.expires_at>now() AND i.updated_at>now()-interval '30 minutes'
  UNION ALL
  SELECT 'teste',md5('t:'||p.user_id::text||':'||p.teste_em::text)::uuid,'teste',p.user_id,NULL::uuid,t.id,t.fcm_token,p.teste_em
    FROM public.looply_push_prefs p JOIN public.looply_push_alvos t ON t.user_id=p.user_id
   WHERE p.teste_em>now()-interval '2 minutes'
  UNION ALL
  SELECT 'partida',md5('pa:'||p.id::text||':'||p.versao::text)::uuid,'game',p.id,p.conversation_id,t.id,t.fcm_token,p.updated_at
    FROM public.looply_partidas p JOIN public.looply_push_alvos t ON t.user_id=p.vez
   WHERE p.status='ativa' AND p.vez IS DISTINCT FROM p.ultimo AND NOT (p.versao=1 AND p.vez=p.criador) AND NOT (p.tipo='batalha' AND p.estado->>'fase'='frota') AND p.updated_at>now()-interval '20 minutes'
     AND NOT EXISTS (SELECT 1 FROM public.chat_presence_sessions s WHERE s.user_id=p.vez AND s.last_seen_at>now()-interval '45 seconds')
  UNION ALL
  SELECT 'partida',md5('pc:'||p.id::text||':'||m.user_id::text)::uuid,'game',p.id,p.conversation_id,t.id,t.fcm_token,p.created_at
    FROM public.looply_partidas p JOIN public.conversation_participants m ON m.conversation_id=p.conversation_id AND m.user_id<>p.criador JOIN public.looply_push_alvos t ON t.user_id=m.user_id
   WHERE p.status='aberta' AND NOT m.user_id=ANY(p.jogadores) AND NOT coalesce(p.opcoes->'recusas','[]'::jsonb) ? m.user_id::text AND p.created_at>now()-interval '30 minutes'
  UNION ALL
  -- aceitaram o meu convite
  SELECT 'partida',md5('pk:'||p.id::text)::uuid,'game',p.id,p.conversation_id,t.id,t.fcm_token,p.updated_at
    FROM public.looply_partidas p JOIN public.looply_push_alvos t ON t.user_id=p.criador
   WHERE p.status='ativa' AND p.versao=1 AND p.ultimo IS DISTINCT FROM p.criador AND p.updated_at>now()-interval '10 minutes'
     AND NOT EXISTS (SELECT 1 FROM public.chat_presence_sessions s WHERE s.user_id=t.user_id AND s.last_seen_at>now()-interval '45 seconds')
  UNION ALL
  -- jogo da velha: convite (inclusive a revanche) e aceite
  SELECT 'velha',md5('vc:'||g.id::text)::uuid,'game',g.id,g.conversation_id,t.id,t.fcm_token,g.created_at
    FROM public.looply_ttt_games g JOIN public.looply_push_alvos t ON t.user_id=CASE WHEN g.invited_by=g.x_player THEN g.o_player ELSE g.x_player END
   WHERE g.status='invited' AND g.created_at>now()-interval '30 minutes'
  UNION ALL
  SELECT 'velha',md5('va:'||g.id::text)::uuid,'game',g.id,g.conversation_id,t.id,t.fcm_token,g.updated_at
    FROM public.looply_ttt_games g JOIN public.looply_push_alvos t ON t.user_id=g.invited_by
   WHERE g.status='active' AND NOT EXISTS (SELECT 1 FROM unnest(g.board) b WHERE b<>'') AND g.updated_at>now()-interval '10 minutes'
     AND NOT EXISTS (SELECT 1 FROM public.chat_presence_sessions s WHERE s.user_id=t.user_id AND s.last_seen_at>now()-interval '45 seconds')
  UNION ALL
  SELECT 'gartic-ok',md5('ga:'||i.game_id::text||':'||i.user_id::text)::uuid,'game',i.game_id,g.conversation_id,t.id,t.fcm_token,i.updated_at
    FROM public.looply_gartic_invites i JOIN public.looply_gartic_games g ON g.id=i.game_id JOIN public.looply_push_alvos t ON t.user_id=i.invited_by
   WHERE i.status='accepted' AND i.updated_at>now()-interval '10 minutes'
     AND NOT EXISTS (SELECT 1 FROM public.chat_presence_sessions s WHERE s.user_id=t.user_id AND s.last_seen_at>now()-interval '45 seconds')
$function$;
CREATE OR REPLACE FUNCTION public.v63_push_candidatos()
 RETURNS TABLE(source text, event_id uuid, kind text, resource_id uuid, conversation_id uuid, token_id uuid, fcm_token text, created_at timestamp with time zone, actor_name text, call_mode text, tipo text, actor_id uuid, message_preview text, sala text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 WITH base AS (SELECT e.*, al.user_id AS para, al.tipo AS tipo_alvo,
   CASE WHEN e.source='chat' THEN 'mensagens' WHEN e.source='incoming-call' THEN 'chamadas' WHEN e.source IN ('story','story-mention') THEN 'whynow' WHEN e.source IN ('letter','community-letter') THEN 'cartas' WHEN e.source IN ('feed','post-mention') THEN 'posts'
        WHEN e.source IN ('gallery','gallery-tag','gallery-mention','archive-gallery-mention') THEN 'galeria' WHEN e.source LIKE 'music%' THEN 'musica' WHEN e.source IN ('jogo','partida','velha','gartic-ok') THEN 'jogos' WHEN e.source IN ('teste','admin_event') OR e.kind='admin_broadcast' THEN NULL ELSE 'curtidas' END AS grupo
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
 SELECT CASE WHEN e.source IN ('partida','velha','gartic-ok') THEN 'jogo' ELSE e.source END,e.event_id,e.kind,e.resource_id,e.conversation_id,e.token_id,e.fcm_token,e.created_at,
        LEFT(COALESCE(NULLIF(BTRIM(p.display_name),''),NULLIF(BTRIM(p.username),''),'Alguém'),64),
        CASE WHEN e.source='incoming-call' AND c.payload->>'mode' IN ('video','audio') THEN c.payload->>'mode' END,
        e.tipo_alvo, a.actor_id,
        CASE WHEN e.source='chat' THEN public.v63_previa_chat(e.event_id,e.token_id) WHEN e.source='feed-comment' THEN public.v63_previa_comentario(e.event_id,e.token_id)
             WHEN e.source='partida' THEN (SELECT CASE WHEN g.status='aberta' THEN 'Está convidando você para jogar ' WHEN g.versao<=1 AND g.criador=e.para THEN 'Aceitou jogar ' WHEN g.tipo='stop' OR g.estado->>'fase'='frota' THEN 'Chamou você para jogar ' ELSE 'Sua vez: ' END || public.v65_nome(g.tipo) FROM public.looply_partidas g WHERE g.id=e.resource_id)
             WHEN e.source='velha' THEN (SELECT CASE WHEN g.status='invited' THEN 'Está convidando você para jogar ' ELSE 'Aceitou jogar ' END || public.v65_nome('velha') FROM public.looply_ttt_games g WHERE g.id=e.resource_id)
             WHEN e.source='jogo' THEN 'Está convidando você para jogar ' || public.v65_nome('gartic')
             WHEN e.source='gartic-ok' THEN 'Aceitou jogar ' || public.v65_nome('gartic')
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
      WHEN 'partida' THEN (SELECT CASE WHEN g.status='aberta' THEN g.criador ELSE coalesce(g.ultimo, g.criador) END FROM public.looply_partidas g WHERE g.id=e.resource_id)
      WHEN 'velha' THEN (SELECT CASE WHEN g.status='invited' THEN g.invited_by WHEN g.invited_by=g.x_player THEN g.o_player ELSE g.x_player END FROM public.looply_ttt_games g WHERE g.id=e.resource_id)
      WHEN 'gartic-ok' THEN (SELECT i.user_id FROM public.looply_gartic_invites i WHERE i.game_id=e.resource_id AND i.status='accepted' ORDER BY i.updated_at DESC LIMIT 1)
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
CREATE OR REPLACE FUNCTION public.v70_convites() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); desde timestamptz := pg_catalog.now() - interval '30 minutes'; r jsonb; m jsonb;
BEGIN
  IF eu IS NULL THEN RAISE EXCEPTION 'login_required' USING ERRCODE = '42501'; END IF;
  SELECT coalesce(pg_catalog.jsonb_agg(x ORDER BY x.em DESC), '[]') INTO r FROM (
    SELECT p.id, p.tipo, p.conversation_id AS c, p.criador AS de, p.created_at AS em FROM public.looply_partidas p
      JOIN public.conversation_participants cp ON cp.conversation_id = p.conversation_id AND cp.user_id = eu
     WHERE p.status = 'aberta' AND p.created_at > desde AND NOT eu = ANY (p.jogadores) AND NOT coalesce(p.opcoes->'recusas', '[]') ? eu::text AND pg_catalog.cardinality(p.jogadores) < (public.v65_gente(p.tipo))[2]
    UNION ALL
    SELECT g.id, 'velha', g.conversation_id, g.invited_by, g.created_at FROM public.looply_ttt_games g
      JOIN public.conversation_participants cp ON cp.conversation_id = g.conversation_id AND cp.user_id = eu
     WHERE g.status = 'invited' AND g.created_at > desde AND g.invited_by <> eu AND eu IN (g.x_player, g.o_player)
    UNION ALL
    SELECT g.id, 'gartic', g.conversation_id, i.invited_by, i.updated_at FROM public.looply_gartic_invites i
      JOIN public.looply_gartic_games g ON g.id = i.game_id
      JOIN public.conversation_participants cp ON cp.conversation_id = g.conversation_id AND cp.user_id = eu
     WHERE i.user_id = eu AND i.status = 'pending' AND i.expires_at > pg_catalog.now() AND i.updated_at > desde AND g.status = 'waiting') x;
  -- os meus convites recentes e o que responderam
  SELECT coalesce(pg_catalog.jsonb_agg(x), '[]') INTO m FROM (
    SELECT p.id, p.tipo, p.conversation_id AS c,
      CASE WHEN p.status = 'cancelada' THEN CASE WHEN p.opcoes ? 'recusas' THEN 'recusado' ELSE 'cancelado' END WHEN p.status <> 'aberta' OR pg_catalog.cardinality(p.jogadores) > 1 THEN 'aceito' ELSE 'espera' END AS s,
      coalesce((SELECT u FROM pg_catalog.unnest(p.jogadores) u WHERE u <> eu LIMIT 1), (p.opcoes->'recusas'->>0)::uuid) AS por
      FROM public.looply_partidas p WHERE p.criador = eu AND p.created_at > desde
    UNION ALL
    SELECT g.id, 'velha', g.conversation_id, CASE g.status WHEN 'invited' THEN 'espera' WHEN 'declined' THEN 'recusado' WHEN 'canceled' THEN 'cancelado' ELSE 'aceito' END,
      CASE WHEN g.x_player = eu THEN g.o_player ELSE g.x_player END
      FROM public.looply_ttt_games g WHERE g.invited_by = eu AND g.created_at > desde
    UNION ALL
    SELECT g.id, 'gartic', g.conversation_id,
      CASE WHEN EXISTS (SELECT 1 FROM public.looply_gartic_players p WHERE p.game_id = g.id AND p.user_id <> eu) THEN 'aceito' WHEN g.status <> 'waiting' THEN 'cancelado'
           WHEN EXISTS (SELECT 1 FROM public.looply_gartic_invites i WHERE i.game_id = g.id AND i.status = 'pending') THEN 'espera' ELSE 'recusado' END,
      coalesce((SELECT p.user_id FROM public.looply_gartic_players p WHERE p.game_id = g.id AND p.user_id <> eu ORDER BY p.joined_at LIMIT 1), (SELECT i.user_id FROM public.looply_gartic_invites i WHERE i.game_id = g.id ORDER BY i.updated_at DESC LIMIT 1))
      FROM public.looply_gartic_games g WHERE g.host_id = eu AND g.created_at > desde AND EXISTS (SELECT 1 FROM public.looply_gartic_invites i WHERE i.game_id = g.id)) x;
  RETURN pg_catalog.jsonb_build_object('para_mim', r, 'meus', m);
END $function$;

CREATE OR REPLACE FUNCTION public.v70_responde(p_id uuid, p_tipo text, p_aceita boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE eu uuid := public.looply_legacy_uid(); c uuid; s text; feito timestamptz;
BEGIN
  IF eu IS NULL THEN RAISE EXCEPTION 'login_required' USING ERRCODE = '42501'; END IF;
  IF p_tipo = 'velha' THEN
    SELECT conversation_id, status, created_at INTO c, s, feito FROM public.looply_ttt_games WHERE id = p_id AND eu IN (x_player, o_player);
    IF c IS NULL OR NOT public.v3_is_conversation_member(c) THEN RAISE EXCEPTION 'game_unavailable' USING ERRCODE = '42501'; END IF;
    IF NOT p_aceita THEN
      IF s = 'invited' THEN PERFORM public.v25_ttt_decline(p_id); END IF;
    ELSIF s = 'invited' AND feito > pg_catalog.now() - interval '30 minutes' THEN PERFORM public.v25_ttt_accept(p_id);
    ELSIF s <> 'active' THEN RETURN pg_catalog.jsonb_build_object('c', c, 'ok', false);
    END IF;
  ELSIF p_tipo = 'gartic' THEN
    SELECT conversation_id INTO c FROM public.looply_gartic_games WHERE id = p_id AND status = 'waiting';
    IF c IS NULL OR NOT public.v3_is_conversation_member(c) THEN RETURN pg_catalog.jsonb_build_object('ok', false); END IF;
    PERFORM public.v26_gartic_action(c, CASE WHEN p_aceita THEN 'accept' ELSE 'decline' END);
    -- a dois, aceitou já começa
    IF p_aceita AND (SELECT kind FROM public.conversations WHERE id = c) = 'direct' THEN
      UPDATE public.looply_gartic_games SET status = 'active', updated_at = pg_catalog.clock_timestamp() WHERE id = p_id AND status = 'waiting' AND (SELECT count(*) FROM public.looply_gartic_players WHERE game_id = p_id) >= 2;
      IF FOUND THEN PERFORM public.v26_gartic_next(p_id); END IF;
    END IF;
  ELSE
    SELECT conversation_id INTO c FROM public.looply_partidas WHERE id = p_id;
    PERFORM public.v65_jogo_mesa(p_id, CASE WHEN p_aceita THEN 'entra' ELSE 'recusa' END);
    IF p_aceita AND NOT EXISTS (SELECT 1 FROM public.looply_partidas WHERE id = p_id AND status <> 'cancelada' AND eu = ANY (jogadores)) THEN RETURN pg_catalog.jsonb_build_object('c', c, 'ok', false); END IF;
  END IF;
  RETURN pg_catalog.jsonb_build_object('c', c, 'ok', true);
END $function$;
REVOKE ALL ON FUNCTION public.v70_convites() FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.v70_convites() TO authenticated;
REVOKE ALL ON FUNCTION public.v70_responde(uuid, text, boolean) FROM PUBLIC, anonymous;
GRANT EXECUTE ON FUNCTION public.v70_responde(uuid, text, boolean) TO authenticated;
NOTIFY pgrst, 'reload schema';
