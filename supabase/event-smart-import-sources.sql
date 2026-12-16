-- Smart Import: only ADD new, disabled sources. Run explicitly after review.
-- Does not modify or delete existing settings, sources, events, or payment data.
insert into public.event_allowed_domains(domain,note) values
 ('vbspaces.com','Official Alicante venue calendar — facts only; activate after permission/terms check'),
 ('chaika.org','Official promoter calendar — facts only; activate after permission/terms check')
on conflict(domain) do nothing;

insert into public.event_sources(name,kind,url,enabled,default_city,default_province,max_events,notes)
select v.name,'jsonld',v.url,false,v.city,v.province,v.limit_count,v.notes
from (values
 ('CHAIKA — гастроли (Коста-Бланка и Валенсия)','https://chaika.org/events/',null::text,null::text,8,'Структурированный ItemList → локальные страницы MusicEvent; до 8 карточек. Сначала проверить условия и ручной импорт.'),
 ('Аликанте — VB Spaces (официальная афиша)','https://www.vbspaces.com/es/eventos/','Alicante','Alicante',30,'Официальный календарь площадки; даты и ссылки, без копирования афиш. Сначала проверить условия и ручной импорт.')
) as v(name,url,city,province,limit_count,notes)
where not exists(select 1 from public.event_sources s where s.url=v.url);
