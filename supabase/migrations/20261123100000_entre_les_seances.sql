-- Phase 5 — Entre les séances : date des séances, plan de la semaine (sabaq / sabqî / manzil)
-- découpé en sessions quotidiennes, devoirs audio, correction différée horodatée, réponse
-- vocale, historique et vue de groupe.
--
-- Les enregistrements sont dans le stockage Supabase (seau privé « homework »), rangés par
-- élève : <élève>/<soumission>.<ext> (élève) et <élève>/reply-<soumission>.<ext> (prof).

-- ---------------------------------------------------------------------------
-- Séances : date et heure prévues (affichées dans l'espace élève)
-- ---------------------------------------------------------------------------

alter table public.live_sessions add column scheduled_at timestamptz;
create index live_sessions_scheduled_idx on public.live_sessions (class_id, scheduled_at) where status <> 'ended';
grant update (scheduled_at) on public.live_sessions to authenticated;

-- ---------------------------------------------------------------------------
-- Aides
-- ---------------------------------------------------------------------------

/** Liste de portions [{ "surah": 112, "from": 1, "to": 4 }, …] bien formée. */
create function public.valid_portions(p jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  e jsonb;
begin
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 30 then
    return false;
  end if;
  for e in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(e) <> 'object'
       or jsonb_typeof(e -> 'surah') is distinct from 'number'
       or jsonb_typeof(e -> 'from') is distinct from 'number'
       or jsonb_typeof(e -> 'to') is distinct from 'number' then
      return false;
    end if;
    if (e ->> 'surah')::numeric not between 1 and 114
       or (e ->> 'from')::numeric < 1
       or (e ->> 'to')::numeric > 286
       or (e ->> 'from')::numeric > (e ->> 'to')::numeric
       or (e ->> 'surah')::numeric <> trunc((e ->> 'surah')::numeric)
       or (e ->> 'from')::numeric <> trunc((e ->> 'from')::numeric)
       or (e ->> 'to')::numeric <> trunc((e ->> 'to')::numeric) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

/** Texte → uuid, ou null s'il n'est pas un uuid (chemins de fichiers). */
create function public.uuid_or_null(v text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return v::uuid;
exception when others then
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Plan de la semaine
-- ---------------------------------------------------------------------------

create table public.study_plans (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  teacher_id uuid references public.profiles (id) on delete set null,
  -- lundi de la semaine
  week_start date not null check (extract(isodow from week_start) = 1),
  -- nombre de petites sessions quotidiennes
  days smallint not null default 5 check (days between 1 and 7),
  sabaq jsonb not null default '[]' check (public.valid_portions(sabaq)),
  sabqi jsonb not null default '[]' check (public.valid_portions(sabqi)),
  manzil jsonb not null default '[]' check (public.valid_portions(manzil)),
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, week_start)
);
comment on table public.study_plans is 'Plan de la semaine fixé par le prof : sabaq (nouveau), sabqî (révisions récentes), manzil (révisions anciennes).';

-- Cases « fait » de l'élève. task = d<jour>-<partie>-<n°> (voir src/core/study/plan.ts).
create table public.plan_checks (
  plan_id uuid not null references public.study_plans (id) on delete cascade,
  task text not null check (task ~ '^d[1-7]-(sabaq|sabqi|manzil)-[0-9]{1,2}$'),
  done_at timestamptz not null default now(),
  primary key (plan_id, task)
);

create function public.plan_student(target uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.student_id from public.study_plans p where p.id = target;
$$;

create function public.fill_study_plan()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.teacher_id := auth.uid();
  new.updated_at := now();
  new.note := nullif(btrim(new.note), '');
  if tg_op = 'INSERT' then
    new.created_at := now();
  end if;
  return new;
end;
$$;
create trigger study_plans_fill before insert or update on public.study_plans
  for each row execute function public.fill_study_plan();

-- ---------------------------------------------------------------------------
-- Devoirs audio
-- ---------------------------------------------------------------------------

create table public.homework (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  teacher_id uuid references public.profiles (id) on delete set null,
  surah smallint not null check (surah between 1 and 114),
  from_ayah smallint not null check (from_ayah between 1 and 286),
  to_ayah smallint not null check (to_ayah between 1 and 286),
  -- consigne : réciter avec le texte affiché, ou de mémoire (texte masqué)
  show_text boolean not null default true,
  instructions text check (instructions is null or char_length(instructions) <= 1000),
  due_on date,
  created_at timestamptz not null default now(),
  check (from_ayah <= to_ayah)
);
create index homework_student_idx on public.homework (student_id, created_at desc);
create index homework_teacher_idx on public.homework (teacher_id, created_at desc);

create table public.homework_submissions (
  id uuid primary key,
  homework_id uuid not null references public.homework (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  audio_path text not null,
  mime text not null check (mime ~ '^audio/[a-z0-9.+-]{1,40}$'),
  duration_ms integer not null check (duration_ms between 1 and 1800000),
  created_at timestamptz not null default now(),
  -- correction terminée par le prof
  reviewed_at timestamptz,
  reply_path text,
  reply_mime text check (reply_mime is null or reply_mime ~ '^audio/[a-z0-9.+-]{1,40}$'),
  reply_duration_ms integer check (reply_duration_ms is null or reply_duration_ms between 1 and 300000),
  reply_text text check (reply_text is null or char_length(reply_text) <= 1000)
);
create index homework_submissions_homework_idx on public.homework_submissions (homework_id, created_at desc);

/** Extension de fichier pour un type audio. */
create function public.audio_ext(mime text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when mime like 'audio/webm%' then 'webm'
    when mime like 'audio/ogg%' then 'ogg'
    when mime like 'audio/mp4%' or mime like 'audio/x-m4a%' or mime like 'audio/aac%' then 'm4a'
    when mime like 'audio/mpeg%' then 'mp3'
    else 'audio'
  end;
$$;

create function public.fill_homework()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.teacher_id := auth.uid();
  new.created_at := now();
  new.instructions := nullif(btrim(new.instructions), '');
  return new;
end;
$$;
create trigger homework_fill before insert on public.homework
  for each row execute function public.fill_homework();

/** L'élève envoie un enregistrement déjà déposé dans le stockage : chemin calculé par la base. */
create function public.fill_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select h.student_id into new.student_id from public.homework h where h.id = new.homework_id;
  new.audio_path := new.student_id::text || '/' || new.id::text || '.' || public.audio_ext(new.mime);
  new.created_at := now();
  new.reviewed_at := null;
  new.reply_path := null;
  new.reply_mime := null;
  new.reply_duration_ms := null;
  new.reply_text := null;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'homework' and o.name = new.audio_path) then
    raise exception 'enregistrement_absent' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger homework_submissions_fill before insert on public.homework_submissions
  for each row execute function public.fill_submission();

-- Erreurs relevées en différé : même vocabulaire qu'en séance, plus le moment dans l'audio.
create table public.homework_corrections (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.homework_submissions (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  word text not null check (word ~ '^[0-9]{1,3}:[0-9]{1,3}:[0-9]{1,3}$'),
  verse text generated always as (split_part(word, ':', 1) || ':' || split_part(word, ':', 2)) stored,
  error_type public.error_type not null,
  tajweed_rule text check (tajweed_rule is null or tajweed_rule ~ '^[a-z_]{1,30}$'),
  comment text check (comment is null or char_length(comment) <= 500),
  -- moment de l'erreur dans l'enregistrement (millisecondes)
  at_ms integer not null check (at_ms between 0 and 1800000),
  created_at timestamptz not null default now()
);
create index homework_corrections_submission_idx on public.homework_corrections (submission_id, at_ms);
create index homework_corrections_student_idx on public.homework_corrections (student_id, created_at desc);

create function public.fill_homework_correction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    select s.student_id into new.student_id from public.homework_submissions s where s.id = new.submission_id;
    new.author_id := auth.uid();
    new.created_at := now();
  end if;
  if new.error_type <> 'tajweed' then
    new.tajweed_rule := null;
  end if;
  new.comment := nullif(btrim(new.comment), '');
  return new;
end;
$$;
create trigger homework_corrections_fill before insert or update on public.homework_corrections
  for each row execute function public.fill_homework_correction();

/** Le prof de l'élève qui a rendu cette soumission. */
create function public.reviews_submission(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.homework_submissions s where s.id = target and public.teaches_student(s.student_id));
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.study_plans enable row level security;
alter table public.plan_checks enable row level security;
alter table public.homework enable row level security;
alter table public.homework_submissions enable row level security;
alter table public.homework_corrections enable row level security;
revoke all on public.study_plans, public.plan_checks, public.homework, public.homework_submissions,
  public.homework_corrections from anon, authenticated;

-- plan : l'élève le lit ; son prof l'écrit
create policy "plan lisible par l'élève et ses profs" on public.study_plans
  for select to authenticated using (student_id = auth.uid() or public.teaches_student(student_id));
create policy "le prof fixe le plan" on public.study_plans
  for insert to authenticated with check (public.teaches_student(student_id));
create policy "le prof modifie le plan" on public.study_plans
  for update to authenticated using (public.teaches_student(student_id)) with check (public.teaches_student(student_id));
create policy "le prof supprime le plan" on public.study_plans
  for delete to authenticated using (public.teaches_student(student_id));
grant select, delete on public.study_plans to authenticated;
grant insert (id, student_id, week_start, days, sabaq, sabqi, manzil, note) on public.study_plans to authenticated;
grant update (days, sabaq, sabqi, manzil, note) on public.study_plans to authenticated;

-- cases « fait » : l'élève coche et décoche ; le prof les voit
create policy "cases lisibles" on public.plan_checks
  for select to authenticated
  using (public.plan_student(plan_id) = auth.uid() or public.teaches_student(public.plan_student(plan_id)));
create policy "l'élève coche" on public.plan_checks
  for insert to authenticated with check (public.plan_student(plan_id) = auth.uid());
create policy "l'élève décoche" on public.plan_checks
  for delete to authenticated using (public.plan_student(plan_id) = auth.uid());
grant select, delete on public.plan_checks to authenticated;
grant insert (plan_id, task) on public.plan_checks to authenticated;

-- devoirs
create policy "devoirs lisibles par l'élève et ses profs" on public.homework
  for select to authenticated using (student_id = auth.uid() or public.teaches_student(student_id));
create policy "le prof donne un devoir" on public.homework
  for insert to authenticated with check (public.teaches_student(student_id));
create policy "le prof modifie un devoir" on public.homework
  for update to authenticated using (public.teaches_student(student_id)) with check (public.teaches_student(student_id));
create policy "le prof retire un devoir" on public.homework
  for delete to authenticated using (public.teaches_student(student_id));
grant select, delete on public.homework to authenticated;
grant insert (id, student_id, surah, from_ayah, to_ayah, show_text, instructions, due_on) on public.homework to authenticated;
grant update (show_text, instructions, due_on) on public.homework to authenticated;

-- soumissions : l'élève envoie ; le prof corrige (par complete_review)
create policy "soumissions lisibles" on public.homework_submissions
  for select to authenticated using (student_id = auth.uid() or public.teaches_student(student_id));
create policy "l'élève rend son devoir" on public.homework_submissions
  for insert to authenticated
  with check (exists (select 1 from public.homework h where h.id = homework_id and h.student_id = auth.uid()));
create policy "l'élève retire un envoi non corrigé" on public.homework_submissions
  for delete to authenticated using (student_id = auth.uid() and reviewed_at is null);
grant select, delete on public.homework_submissions to authenticated;
grant insert (id, homework_id, mime, duration_ms) on public.homework_submissions to authenticated;

-- corrections différées : le prof relève ; l'élève les voit
create policy "corrections différées lisibles" on public.homework_corrections
  for select to authenticated using (student_id = auth.uid() or public.teaches_student(student_id));
create policy "le prof relève une erreur" on public.homework_corrections
  for insert to authenticated with check (author_id = auth.uid() and public.reviews_submission(submission_id));
create policy "le prof modifie une erreur" on public.homework_corrections
  for update to authenticated using (public.teaches_student(student_id)) with check (public.teaches_student(student_id));
create policy "le prof retire une erreur" on public.homework_corrections
  for delete to authenticated using (public.teaches_student(student_id));
grant select, delete on public.homework_corrections to authenticated;
grant insert (submission_id, word, error_type, tajweed_rule, comment, at_ms) on public.homework_corrections to authenticated;
grant update (error_type, tajweed_rule, comment, at_ms) on public.homework_corrections to authenticated;

-- ---------------------------------------------------------------------------
-- Stockage des enregistrements
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('homework', 'homework', false, 15728640, array['audio/*'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "devoirs : lecture par l'élève et ses profs" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'homework'
    and ((storage.foldername(name))[1] = auth.uid()::text
         or public.teaches_student(public.uuid_or_null((storage.foldername(name))[1])))
  );
create policy "devoirs : l'élève dépose ses enregistrements" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'homework'
    and (storage.foldername(name))[1] = auth.uid()::text
    and array_length(storage.foldername(name), 1) = 1
    and storage.filename(name) ~ '^[0-9a-f-]{36}\.(webm|ogg|m4a|mp3|audio)$'
  );
create policy "devoirs : le prof dépose sa réponse" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'homework'
    and array_length(storage.foldername(name), 1) = 1
    and storage.filename(name) ~ '^reply-[0-9a-f-]{36}\.(webm|ogg|m4a|mp3|audio)$'
    and public.teaches_student(public.uuid_or_null((storage.foldername(name))[1]))
  );
create policy "devoirs : chacun retire ses fichiers" on storage.objects
  for delete to authenticated
  using (bucket_id = 'homework' and owner_id = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- Fonctions
-- ---------------------------------------------------------------------------

/** Le prof termine la correction, avec (facultatif) une réponse vocale déjà déposée et un mot. */
create function public.complete_review(submission_id uuid, reply_mime text default null, reply_duration_ms integer default null, reply_text text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  sub public.homework_submissions%rowtype;
  path text;
begin
  select * into sub from public.homework_submissions s where s.id = complete_review.submission_id;
  if not found or not public.teaches_student(sub.student_id) then
    raise exception 'acces_refuse' using errcode = 'P0001';
  end if;
  if reply_mime is not null then
    path := sub.student_id::text || '/reply-' || sub.id::text || '.' || public.audio_ext(reply_mime);
    if not exists (select 1 from storage.objects o where o.bucket_id = 'homework' and o.name = path) then
      raise exception 'enregistrement_absent' using errcode = 'P0001';
    end if;
  end if;
  update public.homework_submissions s set
    reviewed_at = now(),
    reply_path = coalesce(path, s.reply_path),
    reply_mime = coalesce(complete_review.reply_mime, s.reply_mime),
    reply_duration_ms = coalesce(complete_review.reply_duration_ms, s.reply_duration_ms),
    reply_text = coalesce(nullif(btrim(complete_review.reply_text), ''), s.reply_text)
  where s.id = sub.id;
end;
$$;

/** Le prof rouvre une correction (pour ajouter une erreur oubliée ou refaire sa réponse). */
create function public.reopen_review(submission_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.reviews_submission(reopen_review.submission_id) then
    raise exception 'acces_refuse' using errcode = 'P0001';
  end if;
  update public.homework_submissions s set reviewed_at = null where s.id = reopen_review.submission_id;
end;
$$;

/** Devoirs à corriger dans mes classes : le dernier envoi de chaque devoir, s'il n'est pas corrigé. */
create function public.homework_inbox()
returns table (submission_id uuid, homework_id uuid, student_id uuid, student_name text, surah smallint,
               from_ayah smallint, to_ayah smallint, submitted_at timestamptz, duration_ms integer)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.homework_id, l.student_id, l.display_name, l.surah, l.from_ayah, l.to_ayah, l.created_at, l.duration_ms
  from (
    select distinct on (h.id) s.id, h.id as homework_id, h.student_id, p.display_name, h.surah, h.from_ayah, h.to_ayah,
           s.created_at, s.duration_ms, s.reviewed_at
    from public.homework h
    join public.homework_submissions s on s.homework_id = h.id
    join public.profiles p on p.id = h.student_id
    where public.teaches_student(h.student_id)
    order by h.id, s.created_at desc
  ) l
  where l.reviewed_at is null
  order by l.created_at;
$$;

/**
 * Historique d'un élève (lui-même ou son prof) : séances suivies, corrections par type
 * (séances et devoirs), devoirs rendus, dernières erreurs relevées.
 */
create function public.student_history(student uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not (student = auth.uid() or public.teaches_student(student)) then
    raise exception 'acces_refuse' using errcode = 'P0001';
  end if;
  with errs as (
    select c.error_type, c.tajweed_rule, c.word, c.comment, c.created_at, 'session'::text as source, c.session_id as ref
    from public.corrections c where c.student_id = student and c.status = 'confirmed'
    union all
    select hc.error_type, hc.tajweed_rule, hc.word, hc.comment, hc.created_at, 'homework', hc.submission_id
    from public.homework_corrections hc where hc.student_id = student
  )
  select jsonb_build_object(
    'sessions', (
      select count(distinct s.id) from public.live_sessions s
      where s.status = 'ended' and exists (
        select 1 from public.class_members m where m.class_id = s.class_id and m.student_id = student)
        and (exists (select 1 from public.corrections c where c.session_id = s.id and c.student_id = student)
             or exists (select 1 from public.verse_results v where v.session_id = s.id and v.student_id = student)
             or exists (select 1 from public.annotations a where a.session_id = s.id and student = any (a.student_ids)))
    ),
    'homework_assigned', (select count(*) from public.homework h where h.student_id = student),
    'homework_submitted', (select count(distinct s.homework_id) from public.homework_submissions s where s.student_id = student),
    'homework_reviewed', (select count(distinct s.homework_id) from public.homework_submissions s where s.student_id = student and s.reviewed_at is not null),
    'by_type', coalesce((
      select jsonb_agg(jsonb_build_object('error_type', t.error_type, 'tajweed_rule', t.tajweed_rule, 'count', t.n) order by t.n desc)
      from (select error_type, tajweed_rule, count(*) as n from errs group by error_type, tajweed_rule) t
    ), '[]'),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object('word', r.word, 'error_type', r.error_type, 'tajweed_rule', r.tajweed_rule,
                                          'comment', r.comment, 'created_at', r.created_at, 'source', r.source, 'ref', r.ref)
                       order by r.created_at desc)
      from (select * from errs order by created_at desc limit 12) r
    ), '[]')
  ) into result;
  return result;
end;
$$;

/**
 * Vue de groupe pour le prof : progression de chaque élève, devoirs, et erreurs les plus
 * fréquentes de la classe sur les `days` derniers jours (séances et devoirs).
 */
create function public.class_overview(class_id uuid, days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  since timestamptz := now() - make_interval(days => greatest(1, least(days, 365)));
  result jsonb;
begin
  if not (public.teaches_class(class_overview.class_id) or public.is_admin()) then
    raise exception 'acces_refuse' using errcode = 'P0001';
  end if;
  with members as (
    select m.student_id, p.display_name from public.class_members m join public.profiles p on p.id = m.student_id
    where m.class_id = class_overview.class_id
  ),
  errs as (
    select c.error_type, c.tajweed_rule, c.word, c.student_id from public.corrections c
    join public.live_sessions s on s.id = c.session_id
    where s.class_id = class_overview.class_id and c.status = 'confirmed' and c.created_at >= since
    union all
    select hc.error_type, hc.tajweed_rule, hc.word, hc.student_id from public.homework_corrections hc
    join members m on m.student_id = hc.student_id
    where hc.created_at >= since
  )
  select jsonb_build_object(
    'days', greatest(1, least(days, 365)),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
        'student_id', m.student_id,
        'display_name', m.display_name,
        'acquired', (select count(*) from public.verse_progress v where v.student_id = m.student_id and v.status = 'acquired'),
        'learning', (select count(*) from public.verse_progress v where v.student_id = m.student_id and v.status = 'learning'),
        'review', (select count(*) from public.verse_progress v where v.student_id = m.student_id and v.status = 'review'),
        'homework_pending', (
          select count(*) from public.homework h
          where h.student_id = m.student_id and not exists (select 1 from public.homework_submissions s where s.homework_id = h.id)),
        'errors', (select count(*) from errs e where e.student_id = m.student_id)
      ) order by m.display_name)
      from members m
    ), '[]'),
    'by_type', coalesce((
      select jsonb_agg(jsonb_build_object('error_type', t.error_type, 'tajweed_rule', t.tajweed_rule, 'count', t.n) order by t.n desc)
      from (select error_type, tajweed_rule, count(*) as n from errs group by error_type, tajweed_rule) t
    ), '[]'),
    'by_word', coalesce((
      select jsonb_agg(jsonb_build_object('word', w.word, 'count', w.n, 'students', w.s) order by w.n desc, w.word)
      from (select word, count(*) as n, count(distinct student_id) as s from errs group by word order by count(*) desc, word limit 10) w
    ), '[]'),
    'total', (select count(*) from errs)
  ) into result;
  return result;
end;
$$;

revoke execute on function public.complete_review(uuid, text, integer, text), public.reopen_review(uuid),
  public.homework_inbox(), public.student_history(uuid), public.class_overview(uuid, integer) from anon, public;
grant execute on function public.complete_review(uuid, text, integer, text), public.reopen_review(uuid),
  public.homework_inbox(), public.student_history(uuid), public.class_overview(uuid, integer) to authenticated;
