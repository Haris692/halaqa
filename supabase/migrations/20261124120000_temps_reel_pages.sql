-- Mises à jour en direct hors séance (src/services/realtime.ts) : élève qui rejoint une classe,
-- devoirs rendus ou corrigés, plans et cases « fait ». Chaque abonné ne reçoit que les lignes
-- que les politiques RLS l'autorisent à lire.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.class_members, public.homework, public.homework_submissions,
      public.study_plans, public.plan_checks;
  end if;
end;
$$;
