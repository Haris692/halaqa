-- Une seule séance en cours par classe (index live_sessions_one_live) : démarrer une nouvelle
-- séance termine d'abord celle restée ouverte (onglet fermé sans « Terminer »), au lieu
-- d'échouer sur « duplicate key value violates unique constraint ».

create or replace function public.start_session(session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  sid uuid := start_session.session_id;
  cls uuid;
  old uuid;
begin
  perform public.require_teacher(sid);
  select s.class_id into cls from public.live_sessions s where s.id = sid;
  -- l'ancienne séance de la classe est terminée comme par end_session
  for old in select s.id from public.live_sessions s where s.class_id = cls and s.status = 'live' and s.id <> sid loop
    update public.live_sessions set status = 'ended', ended_at = now(), floor_user = null, focus_verse = null where id = old;
    update public.live_rooms set closed = true where live_rooms.session_id = old and kind = 'breakout';
    update public.live_participants set room_id = null, hand_raised_at = null where live_participants.session_id = old;
  end loop;
  update public.live_sessions
  set status = 'live', started_at = coalesce(started_at, now()), current_step = 0, step_started_at = now(), ended_at = null
  where id = sid and status <> 'live';
  insert into public.live_rooms (session_id, kind, name, position, capacity)
  values (sid, 'main', 'Salle principale', 0, 50)
  on conflict do nothing;
end;
$$;
