-- v61: "Ajustar" da galeria oferece oito filtros; a função só aceitava os três antigos e recusava os novos.
-- Nada é apagado: os valores antigos continuam aceitos.
CREATE OR REPLACE FUNCTION public.set_gallery_media_adjustment(p_source text, p_media_id uuid, p_rotation integer, p_position_x integer, p_position_y integer, p_zoom numeric DEFAULT 1, p_filter text DEFAULT 'none'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not public.v6_gallery_visible(p_source,p_media_id) then raise exception 'Media access required' using errcode='42501'; end if;
 if p_rotation is null or p_rotation not in(0,90,180,270) or p_position_x is null or p_position_x not between -20 and 20 or p_position_y is null or p_position_y not between -20 and 20 or p_zoom is null or p_zoom not between 1 and 3 or p_filter is null or p_filter not in('none','vivid','warm','cool','fade','mono','noir','sepia','drama','grayscale(1)','sepia(1)','contrast(1.2) saturate(1.3)') then raise exception 'Invalid edit' using errcode='22023'; end if;
 insert into public.gallery_media_adjustments(source,media_id,rotation,position_x,position_y,zoom,filter,updated_by) values(p_source,p_media_id,p_rotation,p_position_x,p_position_y,p_zoom,p_filter,public.looply_legacy_uid()) on conflict(source,media_id) do update set rotation=excluded.rotation,position_x=excluded.position_x,position_y=excluded.position_y,zoom=excluded.zoom,filter=excluded.filter,updated_by=excluded.updated_by,updated_at=now();
end $function$;

-- Apagar comentário da galeria: a tela oferecia, mas nenhuma regra permitia e nada acontecia.
-- Pode apagar quem escreveu, o dono da foto e a administração.
GRANT DELETE ON public.community_gallery_comments, public.archive_media_comments TO authenticated;
DROP POLICY IF EXISTS v61_apaga ON public.community_gallery_comments;
CREATE POLICY v61_apaga ON public.community_gallery_comments FOR DELETE TO authenticated
 USING (author_id = (SELECT public.looply_legacy_uid()) OR COALESCE((SELECT public.v3_self_is_admin()), false)
  OR EXISTS (SELECT 1 FROM public.community_gallery_media m WHERE m.id = media_id AND m.owner_id = (SELECT public.looply_legacy_uid())));
DROP POLICY IF EXISTS v61_apaga ON public.archive_media_comments;
CREATE POLICY v61_apaga ON public.archive_media_comments FOR DELETE TO authenticated
 USING (author_id = (SELECT public.looply_legacy_uid()) OR COALESCE((SELECT public.v3_self_is_admin()), false));
