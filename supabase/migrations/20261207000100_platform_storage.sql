-- 이미지·파일: 공개 읽기, 쓰기는 본인 폴더(첫 폴더 이름 = 본인 id)만. Supabase Storage 전용(시험 DB에는 storage 스키마가 없어 별도 파일).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

create policy media_read on storage.objects for select to anon, authenticated using (bucket_id = 'media');
create policy media_insert_own on storage.objects for insert to authenticated with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy media_update_own on storage.objects for update to authenticated using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy media_delete_own on storage.objects for delete to authenticated using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
