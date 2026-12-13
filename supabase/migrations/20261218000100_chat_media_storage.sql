-- 대화 첨부 전용 비공개 저장소(#65 2번): 공개 media 버킷과 분리. 읽기·쓰기는 그 대화방 참여자만, 경로 = <대화방 id>/<보낸 사람 id>/<파일>.
-- 읽기는 서명 주소(짧은 시간)로만. Supabase Storage 전용(시험 DB에는 storage 스키마가 없어 별도 파일, 시험은 가짜 storage로 정책만 확인).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-media', 'chat-media', false, 20971520, array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime','audio/webm','audio/ogg','audio/mp4','audio/mpeg','application/pdf','text/plain'])
on conflict (id) do nothing;

create function public.chat_media_thread(name text) returns uuid language sql immutable as $$
  select case when (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then ((storage.foldername(name))[1])::uuid end
$$;
create policy chat_media_read on storage.objects for select to authenticated using (bucket_id = 'chat-media' and public.is_member(public.chat_media_thread(name)));
create policy chat_media_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'chat-media' and public.can_send(public.chat_media_thread(name)) and (storage.foldername(name))[2] = auth.uid()::text);
create policy chat_media_delete on storage.objects for delete to authenticated using (
  bucket_id = 'chat-media' and (storage.foldername(name))[2] = auth.uid()::text);
