-- Local book-page fixtures. These require the standard local test accounts.
insert into public.works (id,title,description,owner_id,is_published,author_names,publisher_name,visibility,source) values
 ('d4200000-0000-4000-8000-000000000001','Grădina dintre pagini','Povestiri despre locuri care rămân cu noi.','d0000000-0000-4000-8000-000000000012',true,array['Ana Popescu'],'Editura Pagina Albă','public','author'),
 ('d4200000-0000-4000-8000-000000000002','Orașul de hârtie','Un roman despre drumuri și întoarceri.','d0000000-0000-4000-8000-000000000012',true,array['Ana Popescu'],'Editura Pagina Albă','public','author'),
 ('d4200000-0000-4000-8000-000000000003','Casa de la capătul verii','Un proiect în lucru.','d0000000-0000-4000-8000-000000000012',false,array['Ana Popescu'],null,'public','author'),
 ('d4200000-0000-4000-8000-000000000004','Caiet privat','Un proiect privat.','d0000000-0000-4000-8000-000000000012',false,array['Ana Popescu'],null,'private','author'),
 ('d4200000-0000-4000-8000-000000000005','Povești de seară',null,null,true,array['Ioana Marin'],'Editura Pagina Albă','public','manual')
on conflict do nothing;
insert into public.work_authors(work_id,author_id,status)
select id,'d0000000-0000-4000-8000-000000000012','confirmed' from public.works
where id in ('d4200000-0000-4000-8000-000000000001','d4200000-0000-4000-8000-000000000002','d4200000-0000-4000-8000-000000000003','d4200000-0000-4000-8000-000000000004') on conflict do nothing;
insert into public.work_publishers(work_id,publisher_id,status)
select id,'d0000000-0000-4000-8000-000000000001','confirmed' from public.works
where id in ('d4200000-0000-4000-8000-000000000001','d4200000-0000-4000-8000-000000000002','d4200000-0000-4000-8000-000000000005') on conflict do nothing;
insert into public.contents(id,kind,account_id,work_id) values
 ('d4200000-0000-4000-8000-000000000010','post','d0000000-0000-4000-8000-000000000012','d4200000-0000-4000-8000-000000000001') on conflict do nothing;
insert into public.posts(content_id,body) values
 ('d4200000-0000-4000-8000-000000000010','Mă bucur să împărtășesc cu voi această carte.') on conflict do nothing;
