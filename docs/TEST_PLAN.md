# Plan de tests – skulrag_races v2.1

## 1. Tests automatisés

| Suite | Commande | Couverture |
|---|---|---|
| Lua (wasmoon, sans serveur) | `cd tests && npm install && npm test` | Syntaxe de **tous** les `.lua` ; `shared/logic.lua` (points, validations, classement, DNF à 0, cashprizes, itinéraires) ; schéma BDD (`DB.normalizeType`, cohérence de `DB.TABLES`, `CREATE TABLE`) ; bridge (sélection auto ou explicite, driver invalide, `hasItem` qbx) ; dispatcher RPC ; PIN des courses fantômes (mauvais PIN, blocage anti-bruteforce, oubli des déverrouillages à la clôture). |
| UI (vitest) | `cd web && npm test` | Palette de couleur d'accent, formats (temps, dates, cashprize), navigation façon navigateur (précédent / suivant / URL), parité des clés FR/EN, traduction de chaque code d'erreur Lua, parité entre le mock et les RPC serveur, course fantôme floutée puis déverrouillée par PIN (Courses) verrouillée dans l'Historique puis déverrouillée par PIN. |
| Lint et build | `cd web && npm run lint && npm run build` | ESLint sans erreur ; génération de `html/`. |

À lancer avant chaque release : les 3 lignes doivent passer.

## 2. Pré-requis des tests en jeu

- Serveur avec `ox_lib`, `oxmysql`, `qbx_core` (+ OneSync ; `ox_inventory` pour l'item tablette).
- 3 joueurs : **A**, **B** et **C**, chacun avec un profil.
Légende : ✅ résultat attendu.

## 3. Démarrage et base de données

| # | Scénario | Résultat attendu |
|---|---|---|
| DB-1 | Base vide, `ensure skulrag_races` | ✅ Les 5 tables `skulrag_races_*` (profiles, routes, events, entries, cashprizes) sont créées, la console affiche `OK` pour chacune puis `database ready`. |
| DB-2 | Redémarrer la ressource | ✅ Aucune modification, aucun avertissement. |
| DB-3 | `ALTER TABLE skulrag_races_events DROP COLUMN pin;` puis restart | ✅ Avertissement « missing column », colonne recréée, `(1 fix(es) applied)`. |
| DB-4 | `ALTER TABLE skulrag_races_routes MODIFY name VARCHAR(10) NULL;` puis restart | ✅ Type et nullabilité corrigés. |
| DB-5 | `DROP INDEX uniq_mode_pseudo ON skulrag_races_profiles;` puis restart | ✅ Index recréé. |
| DB-6 | Doublon de pseudo empêchant la recréation d'un index unique | ✅ Erreur claire en console, ressource désactivée (les RPC renvoient « base non prête »). |
| DB-7 | MariaDB **et** MySQL 8 | ✅ Pas de fausse correction `int(11)` / `int`. |
| DB-8 | Base v2.0 existante (tables settings / managers, colonnes de ban) | ✅ Colonnes `ghost` et `pin` ajoutées à `skulrag_races_events` ; les anciennes tables et colonnes sont conservées sans erreur. |

## 4. Drivers

| # | Scénario | Résultat attendu |
|---|---|---|
| DRV-1 | `Config.Framework = 'auto'` avec qbx_core | ✅ Driver `qbx` sélectionné. |
| DRV-2 | `Config.Framework = 'inexistant'` | ✅ Erreur explicite listant les drivers disponibles. |
| DRV-3 | Copier `bridge/template` vers `bridge/drivers/test`, ne pas implémenter une fonction | ✅ Erreur au chargement indiquant la fonction manquante. |

## 5. Tablette et UI

| # | Scénario | Résultat attendu |
|---|---|---|
| UI-1 | `/races` | ✅ Tablette paysage, animation et prop, page Courses, URL `https://races.ls/races` ; 4 onglets Courses / Itinéraires / Historique / Profil, aucun bouton « Courses fantômes ». |
| UI-2 | Précédent / Suivant / Actualiser, Échap, bouton ✕ | ✅ Comportement de navigateur ; Échap ferme une modale avant la tablette. |
| UI-3 | `Config.UI.accentColor = '#3b82f6'` | ✅ Tous les verts deviennent bleus. |
| UI-4 | `Config.Locale = 'en'` | ✅ UI et notifications en anglais. |
| UI-5 | Item tablette ox_inventory (`skulrag_races.openTablet`) | ✅ La tablette s'ouvre. |

## 6. Profils

| # | Scénario | Résultat attendu |
|---|---|---|
| PRO-1 | B ouvre Profil sans profil | ✅ Formulaire d'inscription. |
| PRO-2 | Pseudo trop court, trop long, ou caractères invalides | ✅ Message d'erreur traduit. |
| PRO-3 | C prend le même pseudo que B | ✅ « pseudo déjà pris ». |
| PRO-4 | B a organisé une course normale et une course fantôme | ✅ Section « Courses que j'ai organisées » : les 2 courses avec leur statut ; la course fantôme a l'icône fantôme et son PIN ; clic sur une course terminée = détails ; pagination de 10. |
| PRO-5 | Après des courses | ✅ Courses gagnées, argent gagné, points, meilleur temps et meilleur tour corrects. |

## 7. Itinéraires

| # | Scénario | Résultat attendu |
|---|---|---|
| RT-1 | Créer un itinéraire « Test » | ✅ Modale du nom, puis page de détails ; « Ajouter un checkpoint » désactivé. |
| RT-2 | « Définir le point de départ » | ✅ `#0` affiché avec ses coordonnées ; l'ajout de checkpoints devient possible. |
| RT-3 | Ajouter 3 checkpoints à différentes positions | ✅ `#1..#3` dans le tableau. |
| RT-4 | Déplacer `#2` à sa position ; saisir `#9` | ✅ `#2` mis à jour ; avec `#9`, erreur « checkpoint introuvable ». |
| RT-5 | Sélectionner `#1` et `#3`, puis supprimer | ✅ Confirmation, puis renumérotation (`#1` = ancien `#2`). |
| RT-6 | « Afficher le circuit » et rouler sur les checkpoints | ✅ Marqueurs, blips et texte 3D `#n` **persistants** ; « Cacher le circuit » les retire. |
| RT-7 | « Valider » sans départ ou sans checkpoint | ✅ Bouton désactivé (et refus côté serveur). |
| RT-8 | Valider, puis modifier un checkpoint | ✅ L'itinéraire repasse en brouillon ; « Planifier » est désactivé jusqu'à une nouvelle validation. |
| RT-9 | Cloner | ✅ Modale du nouveau nom, puis page de détails du clone (en brouillon) avec les mêmes points. |
| RT-10 | Supprimer | ✅ Confirmation, puis retrait de la liste. |
| RT-11 | Créer un 11e itinéraire | ✅ Refus « limite atteinte » (`Config.Routes.maxPerPlayer`). |
| RT-12 | C consulte la liste | ✅ Il ne voit pas les itinéraires de B. |

## 8. Planification et courses

| # | Scénario | Résultat attendu |
|---|---|---|
| RC-1 | B planifie un sprint dans 2 minutes : max 3 participants, points jusqu'à la 2e place, cashprizes 1re = 1000 et 2e = 500 | ✅ Annonce visible par tous, total 1 500 $ seulement. |
| RC-2 | Date passée ou nombre de tours < 1 en circuit | ✅ Refus avec message. |
| RC-3 | B, C et A s'inscrivent ; un 4e joueur essaie | ✅ « course complète ». |
| RC-4 | C se désinscrit puis se réinscrit | ✅ Compteur à jour pour tout le monde (rafraîchissement automatique). |
| RC-5 | B tente de démarrer avant l'heure | ✅ Bouton désactivé (et refus côté serveur). |
| RC-6 | Après l'heure, B clique sur « Démarrer » | ✅ La course disparaît des courses à venir et passe dans « En cours » ; chaque inscrit reçoit un GPS et un marqueur de départ. |
| RC-7 | B donne le GO | ✅ Compte à rebours, véhicules proches gelés, puis GO ; HUD avec position, checkpoint, tour et chrono. |
| RC-8 | Circuit de 3 tours | ✅ Compteur de tours, meilleur tour enregistré. |
| RC-9 | Tous les joueurs arrivent | ✅ Fin automatique, classement et points (3 inscrits, min. 2e : 3 / 2 / 0). |
| RC-10 | **B termine la course pendant que C roule** | ✅ Confirmation ; C est classé DNF avec un temps de **00:00.000** et 0 point ; la course apparaît dans l'historique. |
| RC-11 | Annuler une course programmée ou en staging | ✅ Course retirée, participants notifiés, HUD nettoyé. |
| RC-12 | Un coureur se déconnecte pendant la course | ✅ Pas de blocage. À sa reconnexion, il est resynchronisé (HUD et checkpoint). S'il ne revient pas, il est DNF (0) quand l'organisateur termine la course. |
| RC-13 | Téléportation vers un checkpoint (OneSync) | ✅ Passage refusé par le serveur (tolérance de distance). |
| RC-14 | Restart de la ressource pendant une course | ✅ Une course en staging repasse « programmée » ; une course en cours est clôturée (non-arrivés DNF à 0) et part dans l'historique. |

## 9. Historique

| # | Scénario | Résultat attendu |
|---|---|---|
| HI-1 | Plus de 10 courses terminées | ✅ Pagination de 10 par page. |
| HI-2 | Recherche par nom d'itinéraire, puis par pseudonyme | ✅ Liste filtrée ; `%` et `_` traités littéralement. |
| HI-3 | Clic sur une course | ✅ Détails : itinéraire, date, cashprize (lignes + mention « distribution manuelle »), tableau des scores (DNF à 0). |
| HI-4 | Course fantôme terminée, consultée par B (organisateur) puis C (participant) puis A (étranger) | ✅ B et C la voient avec l'icône fantôme et ouvrent les détails ; pour A, ligne **floutée avec cadenas** et absente des résultats de recherche ; un clic ouvre la saisie du PIN. |

## 10. Courses fantômes

| # | Scénario | Résultat attendu |
|---|---|---|
| GH-1 | B planifie depuis un itinéraire en activant « Course fantôme » sans PIN, puis avec `12` | ✅ Champ PIN affiché sous l'interrupteur ; refus « PIN invalide » (4 à 8 chiffres). |
| GH-2 | B planifie avec le PIN `4242` | ✅ Pour B : carte avec le badge « Fantôme » et « Code PIN à partager : 4242 ». |
| GH-3 | C ouvre Courses | ✅ Carte **floutée avec un cadenas** : ni le nom, ni la date, ni les inscrits ne sont lisibles (aucune donnée envoyée par le serveur). |
| GH-4 | C clique et saisit un mauvais PIN 3 fois | ✅ « PIN incorrect », puis « trop de tentatives » pendant `pinLockoutSeconds`. |
| GH-5 | C saisit `4242` | ✅ La carte se dévoile (badge Fantôme, sans le PIN) ; C peut s'inscrire. |
| GH-6 | C ferme et rouvre la tablette | ✅ La course reste visible (inscrit). A, qui n'a pas saisi le PIN, la voit toujours floutée. |
| GH-7 | RPC `race:register` forgé par A sur la course fantôme | ✅ Refus « code PIN requis ». |
| GH-8 | B démarre la course, GO, fin | ✅ Déroulement identique à une course normale ; HUD au thème sombre fantôme. |
| GH-9 | A déverrouille une course par PIN, puis restart de la ressource (et reconnexion de A) | ✅ La course reste visible pour A (ligne présente dans `skulrag_races_unlocks`). |
| GH-10 | Course fantôme annulée / terminée | ✅ Annulée : ses déverrouillages sont supprimés de `skulrag_races_unlocks`. Terminée : la course quitte Courses mais reste lisible dans l'Historique pour ceux qui l'avaient déverrouillée. |
| GH-11 | Historique : A (non participant) clique sur une course fantôme floutée, saisit 3 fois un mauvais PIN, attend 60 s puis saisit le bon | ✅ « Code PIN incorrect » puis « Trop de tentatives » ; avec le bon PIN, ouverture des détails ; au retour, la ligne n'est plus floutée et ressort dans la recherche. |

## 11. Système ouvert à tous

| # | Scénario | Résultat attendu |
|---|---|---|
| OP-1 | Joueur sans item ni rôle particulier | ✅ Accès à toutes les pages et à la planification (normale ou fantôme). |
| OP-2 | Commande `racesadmin` | ✅ Inexistante. |
## 12. Non-régression UI (navigateur)

`cd web && npm run dev`, puis ouvrir `http://localhost:5173`. Le mock (`src/lib/mock.js`) permet de parcourir toutes les pages sans serveur : course fantôme « Tunnel Run » (PIN `1234`), course fantôme de l'utilisateur (PIN `4242`), historique avec des courses fantômes verrouillées. À vérifier : aucune erreur dans la console et des mises en page correctes à 1280×720 et 1920×1080.
