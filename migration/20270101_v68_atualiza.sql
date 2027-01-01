-- Aplicativo 3.0.16: o comunicado de atualizar volta a cada abertura, mesmo depois de "Marcar como lido".
create or replace function public.v23_mark_global_announcement_read(p_announcement_id uuid) returns boolean language plpgsql security definer set search_path to '' as $$
declare v_reader uuid; v_media text;
begin
  v_reader := public.looply_legacy_uid();
  if v_reader is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select coalesce(a.media_url, '') into v_media from public.global_announcements a where a.id = p_announcement_id and a.is_active = true and a.starts_at <= now() and (a.expires_at is null or a.expires_at > now());
  if not found then raise exception 'announcement_not_available' using errcode = '42501'; end if;
  if v_media like '%/atualiza' then return true; end if;
  insert into public.global_announcement_reads(announcement_id, user_id, read_at) values (p_announcement_id, v_reader, clock_timestamp()) on conflict do nothing;
  return true;
end $$;
insert into public.global_announcements(id, title, body, media_url, created_by) values ('a7a11200-0316-4316-8316-000000000316', 'Atualize o Looply', 'Baixe e toque em Instalar', 'https://looply-atualiza.s0upoetamoiss.workers.dev/atualiza', public.v60_admin_id()) on conflict (id) do nothing;
