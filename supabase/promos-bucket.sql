-- Отдельный бакет для картинок акций (promos).
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.

-- 1. Создаём публичный бакет promos (картинки видны всем посетителям сайта)
insert into storage.buckets (id, name, public)
values ('promos', 'promos', true)
on conflict (id) do update set public = true;

-- 2. Смотреть картинки акций может кто угодно
drop policy if exists "promos: public read" on storage.objects;
create policy "promos: public read"
on storage.objects for select
using (bucket_id = 'promos');

-- 3. Загружать, менять и удалять картинки акций может только администратор
drop policy if exists "promos: admin insert" on storage.objects;
create policy "promos: admin insert"
on storage.objects for insert to authenticated
with check (bucket_id = 'promos' and (auth.jwt() ->> 'email') = '13.pogrebnyak@gmail.com');

drop policy if exists "promos: admin update" on storage.objects;
create policy "promos: admin update"
on storage.objects for update to authenticated
using (bucket_id = 'promos' and (auth.jwt() ->> 'email') = '13.pogrebnyak@gmail.com');

drop policy if exists "promos: admin delete" on storage.objects;
create policy "promos: admin delete"
on storage.objects for delete to authenticated
using (bucket_id = 'promos' and (auth.jwt() ->> 'email') = '13.pogrebnyak@gmail.com');
