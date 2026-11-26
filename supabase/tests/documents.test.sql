-- Documents de classe et partage en séance : le prof dépose, la classe lit, les autres classes
-- ne voient rien ; un document partagé doit être de la classe ; la fin de séance arrête le partage.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

create function pg_temp.signup(uid uuid, invite text) returns void language sql as $$
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', uid::text || '@doc.test',
          jsonb_build_object('invite', invite, 'display_name', left(uid::text, 8)), now(), now());
$$;
create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_admin() returns void language sql as $$
  select set_config('role', 'postgres', true);
$$;

insert into public.staff_invitations (code, role) values ('DOCPRFAAAA', 'teacher'), ('DOCPRFBBBB', 'teacher');
select pg_temp.signup('a2000000-0000-0000-0000-00000000000a', 'DOCPRFAAAA');
select pg_temp.signup('b2000000-0000-0000-0000-00000000000b', 'DOCPRFBBBB');
insert into public.classes (id, teacher_id, name, invite_code) values
  ('c2000000-0000-0000-0000-00000000000a', 'a2000000-0000-0000-0000-00000000000a', 'Doc A', 'DOCCLASSEA'),
  ('c2000000-0000-0000-0000-00000000000b', 'b2000000-0000-0000-0000-00000000000b', 'Doc B', 'DOCCLASSEB');
select pg_temp.signup('e2000000-0000-0000-0000-000000000001', 'DOCCLASSEA');
select pg_temp.signup('e2000000-0000-0000-0000-000000000002', 'DOCCLASSEB');

-- ---- stockage : seul le prof de la classe dépose dans son dossier
select pg_temp.act_as('a2000000-0000-0000-0000-00000000000a');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values ('documents', 'c2000000-0000-0000-0000-00000000000a/d2000000-0000-0000-0000-000000000001.pdf', auth.uid()::text) $$,
  'le prof dépose un PDF dans le dossier de sa classe');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values ('documents', 'c2000000-0000-0000-0000-00000000000b/d2000000-0000-0000-0000-000000000009.pdf', auth.uid()::text) $$,
  '42501', null, 'pas dans le dossier d''une autre classe');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values ('documents', 'c2000000-0000-0000-0000-00000000000a/virus.exe', auth.uid()::text) $$,
  '42501', null, 'nom de fichier contrôlé');

-- ---- table : le chemin est calculé, le fichier doit exister
select lives_ok(
  $$ insert into public.class_documents (id, class_id, title, mime, size_bytes)
     values ('d2000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-00000000000a', '  Leçon 1  ', 'application/pdf', 1000) $$,
  'le prof enregistre le document déposé');
select is((select path || '|' || title || '|' || owner_id::text from public.class_documents where id = 'd2000000-0000-0000-0000-000000000001'),
  'c2000000-0000-0000-0000-00000000000a/d2000000-0000-0000-0000-000000000001.pdf|Leçon 1|a2000000-0000-0000-0000-00000000000a',
  'chemin, titre nettoyé et auteur fixés par la base');
select throws_ok(
  $$ insert into public.class_documents (id, class_id, title, mime, size_bytes)
     values ('d2000000-0000-0000-0000-000000000002', 'c2000000-0000-0000-0000-00000000000a', 'Fantôme', 'application/pdf', 1000) $$,
  'P0001', 'fichier_absent', 'refusé si le fichier n''a pas été déposé');

-- ---- lecture : la classe oui, une autre classe non
select pg_temp.act_as('e2000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.class_documents), 1, 'l''élève de la classe voit le document');
select is((select count(*)::int from storage.objects where bucket_id = 'documents'), 1, 'et peut lire le fichier');
select throws_ok(
  $$ insert into public.class_documents (id, class_id, title, mime, size_bytes)
     values ('d2000000-0000-0000-0000-000000000003', 'c2000000-0000-0000-0000-00000000000a', 'Élève', 'application/pdf', 1000) $$,
  '42501', null, 'un élève ne dépose pas de document');
select pg_temp.act_as('e2000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.class_documents), 0, 'un élève d''une autre classe ne voit rien');
select is((select count(*)::int from storage.objects where bucket_id = 'documents'), 0, 'ni le fichier');

-- ---- partage en séance
select pg_temp.act_as('a2000000-0000-0000-0000-00000000000a');
insert into public.live_sessions (id, class_id, title, created_by) values
  ('5e552000-0000-0000-0000-0000000000a1', 'c2000000-0000-0000-0000-00000000000a', 'A1', auth.uid());
select public.start_session('5e552000-0000-0000-0000-0000000000a1');
select lives_ok(
  $$ update public.live_sessions set shared = '{"kind":"doc","id":"d2000000-0000-0000-0000-000000000001","page":3}' where id = '5e552000-0000-0000-0000-0000000000a1' $$,
  'le prof montre un document de sa classe');
select throws_ok(
  $$ update public.live_sessions set shared = '{"kind":"doc","id":"d2000000-0000-0000-0000-000000000099","page":1}' where id = '5e552000-0000-0000-0000-0000000000a1' $$,
  'P0001', 'document_inconnu', 'pas un document d''ailleurs');
select lives_ok(
  $$ update public.live_sessions set shared = '{"kind":"letter","id":"qaf"}' where id = '5e552000-0000-0000-0000-0000000000a1' $$,
  'le prof montre une lettre sur la bouche 3D');
select pg_temp.act_as('e2000000-0000-0000-0000-000000000001');
update public.live_sessions set shared = null where id = '5e552000-0000-0000-0000-0000000000a1';
select is((select shared ->> 'id' from public.live_sessions where id = '5e552000-0000-0000-0000-0000000000a1'), 'qaf', 'un élève ne change pas ce qui est montré');
select pg_temp.act_as('a2000000-0000-0000-0000-00000000000a');
select public.end_session('5e552000-0000-0000-0000-0000000000a1');
select pg_temp.as_admin();
select is((select shared from public.live_sessions where id = '5e552000-0000-0000-0000-0000000000a1'), null, 'la fin de séance arrête le partage');

select * from finish();
rollback;
