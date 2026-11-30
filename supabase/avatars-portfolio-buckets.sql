-- Бакеты для аватарок и портфолио.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
-- Скрипт можно запускать повторно, он ничего не удаляет из файлов.

-- 1. Оба бакета публичные: фото видны всем посетителям сайта
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true), ('portfolio', 'portfolio', true)
on conflict (id) do update set public = true;

-- 2. Смотреть фото может кто угодно
drop policy if exists "avatars+portfolio: public read" on storage.objects;
create policy "avatars+portfolio: public read"
on storage.objects for select
using (bucket_id in ('avatars', 'portfolio'));

-- 3. Залогиненный пользователь загружает фото только в свою папку (папка = его id)
drop policy if exists "avatars+portfolio: own folder insert" on storage.objects;
create policy "avatars+portfolio: own folder insert"
on storage.objects for insert to authenticated
with check (
  bucket_id in ('avatars', 'portfolio')
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- 4. И может удалять только свои фото
drop policy if exists "avatars+portfolio: own folder delete" on storage.objects;
create policy "avatars+portfolio: own folder delete"
on storage.objects for delete to authenticated
using (
  bucket_id in ('avatars', 'portfolio')
  and (storage.foldername(name))[1] = auth.uid()::text
);
