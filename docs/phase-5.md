# Phase 5 — Entre les séances : compte rendu

23/11/2026.

## Choix appliqués

- **Espace élève** (`/eleve`), page d'accueil de l'élève connecté. Il regroupe :
  - les prochains cours ;
  - le plan du jour ;
  - les devoirs ;
  - la progression ;
  - l'historique ;
  - la classe.
- **Enregistrements des devoirs** : dans le stockage Supabase du serveur.
  - Seau privé `homework`, rangé par élève.
  - Règles d'accès : l'élève dépose et lit ses fichiers ; son prof les lit et dépose sa réponse vocale.
  - Personne d'autre n'y a accès.
  - Le navigateur ne choisit jamais le chemin d'un fichier : la base le calcule et vérifie que le fichier existe.
- **Format audio** : opus à environ 32 kb/s, soit environ 250 Ko par minute. Safari enregistre en `audio/mp4`. Durée maximale : 15 minutes pour un devoir, 5 minutes pour une réponse.
- **Correction différée avec le même vocabulaire qu'en séance** :
  - types d'erreur, règles de tajwid, commentaire ;
  - en plus, le **moment dans l'audio** (horodatage en millisecondes).

  Ces corrections ont leur propre table (`homework_corrections`), pour ne rien changer aux règles des séances de la phase 4.
- **Répétition espacée simple**, proposée au prof qui ajuste :
  - **manzil** : d'abord les versets « à revoir », puis les versets acquis révisés il y a le plus longtemps (ceux jamais révisés en premier) ;
  - **sabqî** : versets « en cours » et versets acquis depuis moins de 14 jours ;
  - **sabaq** : suite de la sourate en cours d'apprentissage. Ordre du Juz 'Amma : d'An-Nâs vers An-Naba'.
- **Sessions quotidiennes** :
  - le sabaq et le manzil sont répartis sur les jours, en petits morceaux consécutifs ;
  - le sabqî se répète chaque jour.

## Ce qui est fait

### Base ([migration](../supabase/migrations/20261123100000_entre_les_seances.sql))

- **Séances datées** (`scheduled_at`) : le prof choisit la date et l'heure en préparant la séance.
- **Tables** :
  - `study_plans` : plan de la semaine (lundi), nombre de sessions, sabaq / sabqî / manzil, mot du prof ;
  - `plan_checks` : cases « fait » ;
  - `homework`, `homework_submissions` : devoirs et envois, réponse vocale et mot du prof ;
  - `homework_corrections` : erreurs horodatées.
- **Fonctions** :
  - `complete_review`, `reopen_review` ;
  - `homework_inbox` : devoirs à corriger ;
  - `student_history` : historique d'un élève ;
  - `class_overview` : vue de groupe sur 7, 30 ou 90 jours.
- **46 tests pgTAP** de plus ([supabase/tests/study.test.sql](../supabase/tests/study.test.sql)), soit **155** au total. Ils passent en local et sur le serveur du PC2.

### Côté élève

- **Prochains cours** : date et heure, passage du jour, règle de la semaine, bouton « Préparer le passage » (mode entraînement). « Rejoindre » apparaît quand la séance est en cours.
- **Plan de la semaine** :
  - les sessions du jour, avec case « fait » et bouton « Commencer » qui ouvre le mode entraînement sur la bonne portion ;
  - la case se **coche toute seule** à la fin de l'entraînement ;
  - toute la semaine reste visible.
- **Devoirs audio** :
  - l'élève s'enregistre dans le lecteur, avec le texte affiché ou masqué selon la consigne, réécoute, recommence ou envoie ;
  - une fois le devoir corrigé, il **réécoute avec chaque erreur qui s'allume au moment où il l'a faite** ;
  - toucher une erreur de la liste ramène l'audio juste avant ;
  - il écoute la réponse vocale de son prof.
- **Progression** (résumé et carte complète), **historique** et **classe** (nom, professeur).

![Réécoute d'un devoir corrigé](captures/phase5-reecoute.png)

### Côté prof

- **Page d'un élève** :
  - **Plan de la semaine** : cette semaine ou la suivante, un bouton « Proposer » par partie, « Reprendre le plan précédent », aperçu des sessions et avancement de l'élève.
  - **Donner un devoir audio** : portion, avec ou sans texte, consigne, date de rendu.
  - **Historique** : séances suivies, devoirs rendus et corrigés, erreurs par type, dernières erreurs.
- **Devoirs à corriger** (espace prof). Pendant l'écoute, le prof touche le mot fautif et choisit l'erreur dans un menu rapide ; le moment de l'audio est noté. Il peut ensuite :
  - mettre à jour la progression (« acquis » ou « à revoir ») ;
  - enregistrer une **réponse vocale** et un mot, puis terminer la correction ;
  - la rouvrir plus tard s'il le faut.
- **Progression du groupe** (page de classe), sur la période choisie :
  - par élève : acquis, en cours, à revoir, devoirs à rendre et erreurs ;
  - pour la classe : erreurs par type et mots les plus repris, de quoi choisir la règle de la semaine suivante.

![Vue de groupe](captures/phase5-groupe.png)

### Qualité

- **Scénario Playwright** ([e2e/devoirs.spec.ts](../e2e/devoirs.spec.ts)), avec un micro simulé. Il enchaîne :
  1. le prof propose et enregistre le plan, puis donne un devoir et date une séance ;
  2. l'élève voit « Demain à 20:00 » et coche une session ;
  3. l'élève s'enregistre et envoie ;
  4. le prof relève deux erreurs à 1,5 s et 3 s, valide et termine ;
  5. à la réécoute, l'erreur de 3 s est allumée et celle de 1,5 s est passée ;
  6. l'historique et la vue de groupe sont à jour.
- Les trois scénarios (phases 3, 4 et 5) passent ensemble.
- **116 tests Vitest**, dont 14 pour le découpage du plan, la répétition espacée et la réécoute.

## Serveur (PC2)

- **Stockage Supabase** activé (fichiers sur le disque WSL, sans transformation d'images, 512 Mo de mémoire au plus).
- **Sauvegarde nocturne** : elle inclut désormais le schéma `storage` et une archive des fichiers audio (`audio-*.tgz`), copiés aussi sur `D:\halaqa-sauvegardes`.
- Voir [serveur.md](serveur.md).

## Comment tester

1. **Prof** : Espace professeur → la classe → un élève.
   - Dans « Plan de la semaine », touchez « Proposer » pour chaque partie, ajustez, puis « Enregistrer le plan ».
   - « Donner un devoir audio » (par exemple Al-Ikhlâs 1-4, de mémoire).
2. **Prof** : dans « Préparer une séance », remplissez **Date et heure prévues**, puis « Enregistrer ».
3. **Élève** : accueil → **Mon espace élève**. Vérifiez « Prochains cours », puis « Commencer » sur une session du jour. À la fin, la case est cochée.
4. **Élève** : ouvrez le devoir → « S'enregistrer » → « Arrêter » → « Envoyer à mon professeur ».
5. **Prof** : espace prof → « Devoirs à corriger ». Lancez l'écoute, touchez un mot au moment de l'erreur, puis choisissez le type. Pour finir : « Terminer la correction », avec une réponse vocale si vous voulez.
6. **Élève** : rouvrez le devoir et lancez l'écoute. Les mots fautifs s'allument au moment de l'erreur.
7. **Prof** : page de classe → « Progression du groupe ».

## Limites connues

- **Pas de notification** (e-mail ou push) quand un devoir est donné ou corrigé : l'élève le voit en ouvrant son espace. Les e-mails demandent un service SMTP (cf. serveur.md) ; les notifications push viendront avec la PWA en phase 6.
- **Moment de l'erreur** : c'est l'instant où le prof touche le mot ; s'il réagit avec un temps de retard, la réécoute démarre 1 s avant pour compenser.
- **Réécoute sur iPhone** : Safari ne lit pas toujours le format webm enregistré par Chrome. Un élève sur iPhone lit ses propres enregistrements (mp4), mais un prof sur iPhone qui écoute un élève sous Android peut avoir besoin d'un autre navigateur. À vérifier sur appareils réels.
- **Le plan n'est pas recalculé automatiquement** chaque semaine : le prof le fixe, avec les propositions et « Reprendre le plan précédent ».
- **Sessions cochées à la main** : l'élève peut cocher sans avoir fait l'entraînement. C'est voulu : il peut réviser hors de l'application, avec son Mushaf papier.
