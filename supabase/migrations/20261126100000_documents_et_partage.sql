-- Documents de classe (PDF, images) déposés par le prof, et partage pendant la séance :
-- le prof montre à tous un document (page par page) ou une lettre sur la bouche 3D.

create table public.class_documents (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  owner_id uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  mime text not null check (mime in ('application/pdf', 'image/png', 'image/jpeg', 'image/webp')),
  size_bytes integer not null check (size_bytes between 1 and 26214400),
  path text not null unique,
  created_at timestamptz not null default now()
);
create index class_documents_class_idx on public.class_documents (class_id, created_at desc);

/** Extension de fichier d'un document. */
create function public.document_ext(mime text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case mime when 'application/pdf' then 'pdf' when 'image/png' then 'png' when 'image/jpeg' then 'jpg' else 'webp' end;
$$;

/** Le prof enregistre un fichier déjà déposé dans le stockage : chemin calculé par la base. */
create function public.fill_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.teaches_class(new.class_id) then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  new.owner_id := auth.uid();
  new.created_at := now();
  new.title := btrim(new.title);
  new.path := new.class_id::text || '/' || new.id::text || '.' || public.document_ext(new.mime);
  if not exists (select 1 from storage.objects o where o.bucket_id = 'documents' and o.name = new.path) then
    raise exception 'fichier_absent' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger class_documents_fill before insert on public.class_documents
  for each row execute function public.fill_document();

alter table public.class_documents enable row level security;
revoke all on public.class_documents from anon;
create policy "documents lisibles par la classe" on public.class_documents
  for select to authenticated using (public.teaches_class(class_id) or public.member_of_class(class_id));
create policy "le prof dépose des documents" on public.class_documents
  for insert to authenticated with check (public.teaches_class(class_id));
create policy "le prof renomme ses documents" on public.class_documents
  for update to authenticated using (public.teaches_class(class_id)) with check (public.teaches_class(class_id));
create policy "le prof retire des documents" on public.class_documents
  for delete to authenticated using (public.teaches_class(class_id));
revoke insert, update on public.class_documents from authenticated;
grant select, delete on public.class_documents to authenticated;
grant insert (id, class_id, title, mime, size_bytes) on public.class_documents to authenticated;
grant update (title) on public.class_documents to authenticated;

-- Stockage : un dossier par classe ; lu par la classe, rempli et vidé par son prof.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 26214400, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "documents : lecture par la classe" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documents'
    and (public.teaches_class(public.uuid_or_null((storage.foldername(name))[1]))
         or public.member_of_class(public.uuid_or_null((storage.foldername(name))[1])))
  );
create policy "documents : le prof dépose" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documents'
    and array_length(storage.foldername(name), 1) = 1
    and storage.filename(name) ~ '^[0-9a-f-]{36}\.(pdf|png|jpg|webp)$'
    and public.teaches_class(public.uuid_or_null((storage.foldername(name))[1]))
  );
create policy "documents : le prof retire" on storage.objects
  for delete to authenticated
  using (bucket_id = 'documents' and public.teaches_class(public.uuid_or_null((storage.foldername(name))[1])));

-- ---------------------------------------------------------------------------
-- Partage en séance : { "kind": "doc", "id": "<document>", "page": 1 } ou { "kind": "letter", "id": "ba" }
-- ---------------------------------------------------------------------------

alter table public.live_sessions add column shared jsonb
  check (
    shared is null
    or (jsonb_typeof(shared) = 'object'
        and ((shared ->> 'kind' = 'doc' and (shared ->> 'id') ~ '^[0-9a-f-]{36}$'
              and jsonb_typeof(shared -> 'page') = 'number' and (shared ->> 'page')::numeric between 1 and 2000)
             or (shared ->> 'kind' = 'letter' and (shared ->> 'id') ~ '^[a-z0-9-]{1,20}$')))
  );
grant update (shared) on public.live_sessions to authenticated;

/** Un document partagé appartient à la classe de la séance ; une séance terminée ne partage plus rien. */
create function public.check_shared()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'ended' then
    new.shared := null;
  elsif new.shared is not null and new.shared ->> 'kind' = 'doc'
    and (tg_op = 'INSERT' or new.shared is distinct from old.shared)
    and not exists (select 1 from public.class_documents d where d.id = (new.shared ->> 'id')::uuid and d.class_id = new.class_id) then
    raise exception 'document_inconnu' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger live_sessions_shared before insert or update on public.live_sessions
  for each row execute function public.check_shared();

/** Document retiré : on arrête de le montrer. */
create function public.unshare_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.live_sessions s set shared = null
  where s.class_id = old.class_id and s.shared ->> 'kind' = 'doc' and s.shared ->> 'id' = old.id::text;
  return old;
end;
$$;
create trigger class_documents_unshare after delete on public.class_documents
  for each row execute function public.unshare_document();

revoke execute on function public.document_ext(text), public.fill_document(), public.check_shared(), public.unshare_document() from public, anon;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.class_documents;
  end if;
end;
$$;
