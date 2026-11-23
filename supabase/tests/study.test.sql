-- Tests de la phase 5 (entre les séances) : plan de la semaine, cases « fait », devoirs audio,
-- stockage des enregistrements, correction différée, historique et vue de groupe.
-- Scénario : prof A (classe A : élèves 1 et 2), prof B (classe B : élève 3).
begin;
create extension if not exists pgtap with schema extensions;
select plan(46);

create function pg_temp.signup(uid uuid, invite text) returns void language sql as $$
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', uid::text || '@study.test',
          jsonb_build_object('invite', invite, 'display_name', left(uid::text, 8)), now(), now());
$$;
create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.as_db() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;

insert into public.staff_invitations (code, role) values ('STUDYPRFAA', 'teacher'), ('STUDYPRFBB', 'teacher');
select pg_temp.signup('a0000000-0000-0000-0000-0000000000a5', 'STUDYPRFAA');
select pg_temp.signup('b0000000-0000-0000-0000-0000000000b5', 'STUDYPRFBB');
insert into public.classes (id, teacher_id, name, invite_code) values
  ('c0000000-0000-0000-0000-0000000000a5', 'a0000000-0000-0000-0000-0000000000a5', 'Étude A', 'STUDYCLASA'),
  ('c0000000-0000-0000-0000-0000000000b5', 'b0000000-0000-0000-0000-0000000000b5', 'Étude B', 'STUDYCLASB');
select pg_temp.signup('e0000000-0000-0000-0000-0000000000a1', 'STUDYCLASA');
select pg_temp.signup('e0000000-0000-0000-0000-0000000000a2', 'STUDYCLASA');
select pg_temp.signup('e0000000-0000-0000-0000-0000000000b3', 'STUDYCLASB');

-- ------------------------------------------------------------------ séances datées
select pg_temp.act_as('a0000000-0000-0000-0000-0000000000a5');
insert into public.live_sessions (id, class_id, title, created_by, scheduled_at) values
  ('5e550000-0000-0000-0000-0000000000a5', 'c0000000-0000-0000-0000-0000000000a5', 'Jeudi', auth.uid(), now() + interval '2 days');
select lives_ok($$ update public.live_sessions set scheduled_at = now() + interval '3 days' where id = '5e550000-0000-0000-0000-0000000000a5' $$, 'le prof change la date prévue');
select pg_temp.act_as('e0000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.live_sessions where scheduled_at > now()), 1, 'l''élève voit le prochain cours de sa classe');
select pg_temp.act_as('e0000000-0000-0000-0000-0000000000b3');
select is((select count(*)::int from public.live_sessions where scheduled_at > now()), 0, 'mais pas ceux d''une autre classe');

-- ------------------------------------------------------------------ plan de la semaine
select pg_temp.act_as('a0000000-0000-0000-0000-0000000000a5');
select lives_ok($$
  insert into public.study_plans (id, student_id, week_start, days, sabaq, sabqi, manzil, note) values
    ('9a000000-0000-0000-0000-0000000000a1', 'e0000000-0000-0000-0000-0000000000a1', date '2026-11-23', 5,
     '[{"surah": 78, "from": 1, "to": 10}]', '[{"surah": 112, "from": 1, "to": 4}]',
     '[{"surah": 114, "from": 1, "to": 6}, {"surah": 113, "from": 1, "to": 5}]', '  Bon courage  ')
$$, 'le prof fixe le plan de son élève');
select is((select teacher_id from public.study_plans where id = '9a000000-0000-0000-0000-0000000000a1'),
  'a0000000-0000-0000-0000-0000000000a5'::uuid, 'le prof du plan est rempli par la base');
select is((select note from public.study_plans where id = '9a000000-0000-0000-0000-0000000000a1'), 'Bon courage', 'note nettoyée');
select throws_ok($$
  insert into public.study_plans (student_id, week_start) values ('e0000000-0000-0000-0000-0000000000a1', date '2026-11-24')
$$, '23514', null, 'la semaine commence un lundi');
select throws_ok($$
  insert into public.study_plans (student_id, week_start, sabaq) values ('e0000000-0000-0000-0000-0000000000a2', date '2026-11-23', '[{"surah": 115, "from": 1, "to": 2}]')
$$, '23514', null, 'portion invalide refusée');
select throws_ok($$
  insert into public.study_plans (student_id, week_start, sabaq) values ('e0000000-0000-0000-0000-0000000000a2', date '2026-11-23', '[{"surah": 2, "from": 5, "to": 3}]')
$$, '23514', null, 'portion à l''envers refusée');
select throws_ok($$
  insert into public.study_plans (student_id, week_start) values ('e0000000-0000-0000-0000-0000000000b3', date '2026-11-23')
$$, '42501', null, 'pas de plan pour l''élève d''un autre prof');

select pg_temp.act_as('e0000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.study_plans), 1, 'l''élève voit son plan');
update public.study_plans set days = 7;
select is((select days::int from public.study_plans), 5, 'l''élève ne modifie pas son plan');
select lives_ok($$ insert into public.plan_checks (plan_id, task) values ('9a000000-0000-0000-0000-0000000000a1', 'd1-sabaq-1') $$, 'l''élève coche une session');
select throws_ok($$ insert into public.plan_checks (plan_id, task) values ('9a000000-0000-0000-0000-0000000000a1', 'n''importe') $$,
  '23514', null, 'clé de case invalide refusée');
select pg_temp.act_as('e0000000-0000-0000-0000-0000000000a2');
select is((select count(*)::int from public.study_plans), 0, 'un camarade ne voit pas le plan');
select throws_ok($$ insert into public.plan_checks (plan_id, task) values ('9a000000-0000-0000-0000-0000000000a1', 'd2-sabaq-1') $$,
  '42501', null, 'ni ne coche à sa place');
select pg_temp.act_as('a0000000-0000-0000-0000-0000000000a5');
select is((select count(*)::int from public.plan_checks), 1, 'le prof voit les cases cochées');
select pg_temp.act_as('b0000000-0000-0000-0000-0000000000b5');
select is((select count(*)::int from public.study_plans) + (select count(*)::int from public.plan_checks), 0, 'un autre prof ne voit rien');

-- ------------------------------------------------------------------ devoirs audio
select pg_temp.act_as('a0000000-0000-0000-0000-0000000000a5');
select lives_ok($$
  insert into public.homework (id, student_id, surah, from_ayah, to_ayah, show_text, instructions) values
    ('40000000-0000-0000-0000-0000000000a1', 'e0000000-0000-0000-0000-0000000000a1', 112, 1, 4, false, 'De mémoire')
$$, 'le prof donne un devoir');
select throws_ok($$
  insert into public.homework (student_id, surah, from_ayah, to_ayah) values ('e0000000-0000-0000-0000-0000000000b3', 1, 1, 7)
$$, '42501', null, 'pas de devoir à l''élève d''un autre prof');

select pg_temp.act_as('e0000000-0000-0000-0000-0000000000a1');
select throws_ok($$
  insert into public.homework_submissions (id, homework_id, mime, duration_ms) values
    ('50000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000a1', 'audio/webm', 12000)
$$, 'P0001', 'enregistrement_absent', 'envoi refusé tant que le fichier n''est pas déposé');
select lives_ok($$
  insert into storage.objects (bucket_id, name, owner_id) values
    ('homework', 'e0000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a1.webm', auth.uid()::text)
$$, 'l''élève dépose son enregistrement dans son dossier');
select throws_ok($$
  insert into storage.objects (bucket_id, name, owner_id) values
    ('homework', 'e0000000-0000-0000-0000-0000000000a2/50000000-0000-0000-0000-0000000000a9.webm', auth.uid()::text)
$$, '42501', null, 'pas dans le dossier d''un camarade');
select throws_ok($$
  insert into storage.objects (bucket_id, name, owner_id) values
    ('homework', 'e0000000-0000-0000-0000-0000000000a1/reply-50000000-0000-0000-0000-0000000000a1.webm', auth.uid()::text)
$$, '42501', null, 'ni à la place de la réponse du prof');
select lives_ok($$
  insert into public.homework_submissions (id, homework_id, mime, duration_ms) values
    ('50000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000a1', 'audio/webm', 12000)
$$, 'l''élève rend son devoir');
select is((select audio_path from public.homework_submissions where id = '50000000-0000-0000-0000-0000000000a1'),
  'e0000000-0000-0000-0000-0000000000a1/50000000-0000-0000-0000-0000000000a1.webm', 'chemin calculé par la base');
select throws_ok($$
  insert into public.homework_corrections (submission_id, word, error_type, at_ms) values
    ('50000000-0000-0000-0000-0000000000a1', '112:1:1', 'haraka', 1000)
$$, '42501', null, 'l''élève ne se corrige pas lui-même');

select pg_temp.act_as('e0000000-0000-0000-0000-0000000000a2');
select is((select count(*)::int from public.homework) + (select count(*)::int from public.homework_submissions)
  + (select count(*)::int from storage.objects where bucket_id = 'homework'), 0, 'un camarade ne voit ni devoir ni enregistrement');

select pg_temp.act_as('a0000000-0000-0000-0000-0000000000a5');
select is((select count(*)::int from storage.objects where bucket_id = 'homework'), 1, 'le prof accède à l''enregistrement');
select is((select count(*)::int from public.homework_inbox()), 1, 'le devoir apparaît dans les devoirs à corriger');
select lives_ok($$
  insert into public.homework_corrections (submission_id, word, error_type, tajweed_rule, comment, at_ms) values
    ('50000000-0000-0000-0000-0000000000a1', '112:2:1', 'tajweed', 'qalqala', ' Le dâl ', 4200),
    ('50000000-0000-0000-0000-0000000000a1', '112:3:2', 'forgotten', 'madd', null, 7800)
$$, 'le prof relève deux erreurs horodatées');
select is((select student_id from public.homework_corrections where at_ms = 4200), 'e0000000-0000-0000-0000-0000000000a1'::uuid, 'élève rempli par la base');
select is((select tajweed_rule from public.homework_corrections where at_ms = 7800), null, 'règle effacée hors tajwid');
select lives_ok($$
  insert into storage.objects (bucket_id, name, owner_id) values
    ('homework', 'e0000000-0000-0000-0000-0000000000a1/reply-50000000-0000-0000-0000-0000000000a1.webm', auth.uid()::text)
$$, 'le prof dépose sa réponse vocale');
select lives_ok($$ select public.complete_review('50000000-0000-0000-0000-0000000000a1', 'audio/webm', 5000, 'Très bien') $$, 'le prof termine la correction');
select is((select reply_path from public.homework_submissions where id = '50000000-0000-0000-0000-0000000000a1'),
  'e0000000-0000-0000-0000-0000000000a1/reply-50000000-0000-0000-0000-0000000000a1.webm', 'réponse rattachée');
select is((select count(*)::int from public.homework_inbox()), 0, 'plus rien à corriger');

select pg_temp.act_as('b0000000-0000-0000-0000-0000000000b5');
select throws_ok($$ select public.complete_review('50000000-0000-0000-0000-0000000000a1') $$, 'P0001', 'acces_refuse', 'un autre prof ne corrige pas');
select is((select count(*)::int from public.homework_corrections), 0, 'ni ne voit les erreurs');

select pg_temp.act_as('e0000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.homework_corrections), 2, 'l''élève voit ses erreurs horodatées');
delete from public.homework_submissions;
select is((select count(*)::int from public.homework_submissions), 1, 'un envoi corrigé ne peut plus être retiré');

-- ------------------------------------------------------------------ historique et vue de groupe
select is((public.student_history('e0000000-0000-0000-0000-0000000000a1') ->> 'homework_reviewed')::int, 1, 'historique : devoir corrigé');
select is(jsonb_array_length(public.student_history('e0000000-0000-0000-0000-0000000000a1') -> 'recent'), 2, 'historique : dernières erreurs');
select throws_ok($$ select public.student_history('e0000000-0000-0000-0000-0000000000a2') $$, 'P0001', 'acces_refuse', 'pas l''historique d''un camarade');
select throws_ok($$ select public.class_overview('c0000000-0000-0000-0000-0000000000a5') $$, 'P0001', 'acces_refuse', 'la vue de groupe est réservée au prof');
select pg_temp.act_as('a0000000-0000-0000-0000-0000000000a5');
select is((public.class_overview('c0000000-0000-0000-0000-0000000000a5', 30) ->> 'total')::int, 2, 'vue de groupe : erreurs de la période');

select * from finish();
rollback;
