-- Inscription ouverte avec validation : on peut créer un compte sans invitation (adresse,
-- mot de passe, case anti-robot Cloudflare Turnstile vérifiée par l'authentification), mais
-- le compte reste « en attente » et ne donne accès à rien tant qu'un admin ne l'a pas validé.
-- Les liens d'invitation (classe, prof, admin) restent valables et ne passent pas par l'attente :
-- le lien partagé par le prof ou l'admin vaut validation.

alter table public.profiles add column approved boolean not null default true;
alter table public.profiles add column approved_at timestamptz;
comment on column public.profiles.approved is 'Faux pour une inscription sans invitation, tant qu''un admin ne l''a pas validée.';

-- Un compte en attente n'a aucun rôle effectif : toutes les vérifications de rôle l'excluent.
create or replace function public.current_role_is(roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.approved and p.role = any (roles));
$$;

-- Sans invitation valide : compte élève en attente, sans classe (au lieu d'un refus).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(btrim(coalesce(new.raw_user_meta_data ->> 'invite', '')));
  v_name text := btrim(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  target_class public.classes%rowtype;
  invitation public.staff_invitations%rowtype;
begin
  if v_name = '' then
    v_name := split_part(coalesce(new.email, ''), '@', 1);
  end if;
  v_name := left(v_name, 60);

  if v_code <> '' then
    select * into target_class from public.classes where invite_code = v_code and invite_open;
    if found then
      insert into public.profiles (id, display_name, role, approved_at) values (new.id, v_name, 'student', now());
      insert into public.class_members (class_id, student_id) values (target_class.id, new.id);
      return new;
    end if;

    select * into invitation from public.staff_invitations
    where staff_invitations.code = v_code and used_at is null and expires_at > now()
    for update;
    if found then
      insert into public.profiles (id, display_name, role, approved_at) values (new.id, v_name, invitation.role, now());
      update public.staff_invitations set used_by = new.id, used_at = now() where staff_invitations.code = invitation.code;
      return new;
    end if;

    -- un code a été donné mais il n'est pas (ou plus) valable : on le signale
    raise exception 'invitation_invalide' using errcode = 'P0001', hint = 'Code d''invitation invalide ou expiré.';
  end if;

  insert into public.profiles (id, display_name, role, approved) values (new.id, v_name, 'student', false);
  return new;
end;
$$;

-- Rejoindre une classe par code : réservé aux comptes validés (current_role_is l'exige déjà).

/** Admin : comptes en attente de validation. */
create function public.admin_pending_users()
returns table (id uuid, email text, display_name text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  return query
    select p.id, u.email::text, p.display_name, p.created_at
    from public.profiles p join auth.users u on u.id = p.id
    where not p.approved
    order by p.created_at;
end;
$$;

/** Admin : valide un compte en attente, avec son rôle et (pour un élève) sa classe. */
create function public.admin_approve_user(target uuid, new_role public.app_role default 'student', class_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  update public.profiles set approved = true, approved_at = now(), role = new_role
  where id = target and not approved;
  if not found then
    raise exception 'compte_inconnu' using errcode = 'P0001';
  end if;
  if admin_approve_user.class_id is not null and new_role = 'student' then
    insert into public.class_members (class_id, student_id) values (admin_approve_user.class_id, target) on conflict do nothing;
  end if;
end;
$$;

/** Admin : refuse une demande (le compte en attente est supprimé). */
create function public.admin_reject_user(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'acces_refuse' using errcode = '42501';
  end if;
  delete from auth.users u where u.id = target and exists (select 1 from public.profiles p where p.id = target and not p.approved);
  if not found then
    raise exception 'compte_inconnu' using errcode = 'P0001';
  end if;
end;
$$;

revoke execute on function public.admin_pending_users(), public.admin_approve_user(uuid, public.app_role, uuid),
  public.admin_reject_user(uuid) from public, anon;
grant execute on function public.admin_pending_users(), public.admin_approve_user(uuid, public.app_role, uuid),
  public.admin_reject_user(uuid) to authenticated;

/**
 * Validation par adresse e-mail, pour l'exploitation du serveur (pas appelable depuis l'application) :
 *   select public.approve_email('nom@exemple.fr', 'admin');
 *   select public.approve_email('eleve@exemple.fr', 'student', 'ABCDEFGHJK');  -- avec le code de sa classe
 */
create function public.approve_email(email text, new_role public.app_role default 'student', class_code text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid;
  cls uuid;
begin
  select u.id into target from auth.users u where lower(u.email) = lower(btrim(approve_email.email));
  if target is null then
    return 'aucun compte pour ' || approve_email.email;
  end if;
  update public.profiles set approved = true, approved_at = coalesce(approved_at, now()), role = new_role where id = target;
  if class_code is not null and new_role = 'student' then
    select c.id into cls from public.classes c where c.invite_code = upper(replace(btrim(class_code), '-', ''));
    if cls is null then
      return 'compte validé, mais classe introuvable pour le code ' || class_code;
    end if;
    insert into public.class_members (class_id, student_id) values (cls, target) on conflict do nothing;
  end if;
  return 'compte validé : ' || approve_email.email || ' (' || new_role || ')';
end;
$$;
revoke execute on function public.approve_email(text, public.app_role, text) from public, anon, authenticated;
