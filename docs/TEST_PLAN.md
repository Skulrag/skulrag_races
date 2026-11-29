# Plan de tests – skulrag_races v2

## 1. Tests automatisés

| Suite | Commande | Couverture |
|---|---|---|
| Lua (wasmoon, sans serveur) | `cd tests && npm install && npm test` | Syntaxe de **tous** les `.lua` ; `shared/logic.lua` (points, validations, classement, DNF à 0, cashprizes, itinéraires) ; schéma BDD (`DB.normalizeType`, cohérence de `DB.TABLES`, `CREATE TABLE`) ; bridge (sélection auto ou explicite, driver invalide, `hasItem` qbx) ; dispatcher RPC ; contrôle d'accès illégal (item, PIN, verrouillage, expiration, gérant). |
| UI (vitest) | `cd web && npm test` | Palette de couleur d'accent, formats (temps, dates, cashprize), navigation façon navigateur (précédent / suivant / URL), parité des clés FR/EN, traduction de chaque code d'erreur Lua, parité entre le mock et les RPC serveur. |
| Lint et build | `cd web && npm run lint && npm run build` | ESLint sans erreur ; génération de `html/`. |

À lancer avant chaque release : les 3 lignes doivent passer.

## 2. Pré-requis des tests en jeu

- Serveur avec `ox_lib`, `oxmysql`, `qbx_core`, `ox_inventory` (+ OneSync).
- 3 joueurs : **A** (gérant), **B** et **C** (joueurs).
- `racesadmin manager add <citizenid de A>` exécuté.
- Item `ghost_usb` déclaré dans ox_inventory.

Légende : ✅ résultat attendu.

## 3. Démarrage et base de données

| # | Scénario | Résultat attendu |
|---|---|---|
| DB-1 | Base vide, `ensure skulrag_races` | ✅ Les 7 tables `skulrag_races_*` sont créées, la console affiche `OK` pour chacune puis `database ready`, et le PIN `0000` est inséré. |
| DB-2 | Redémarrer la ressource | ✅ Aucune modification, aucun avertissement. |
| DB-3 | `ALTER TABLE skulrag_races_profiles DROP COLUMN ban_reason;` puis restart | ✅ Avertissement « missing column », colonne recréée, `(1 fix(es) applied)`. |
| DB-4 | `ALTER TABLE skulrag_races_routes MODIFY name VARCHAR(10) NULL;` puis restart | ✅ Type et nullabilité corrigés. |
| DB-5 | `DROP INDEX uniq_mode_pseudo ON skulrag_races_profiles;` puis restart | ✅ Index recréé. |
| DB-6 | Doublon de pseudo empêchant la recréation d'un index unique | ✅ Erreur claire en console, ressource désactivée (les RPC renvoient « base non prête »). |
| DB-7 | MariaDB **et** MySQL 8 | ✅ Pas de fausse correction `int(11)` / `int`. |

## 4. Drivers

| # | Scénario | Résultat attendu |
|---|---|---|
| DRV-1 | `Config.Framework = 'auto'` avec qbx_core | ✅ Driver `qbx` sélectionné. |
| DRV-2 | `Config.Framework = 'inexistant'` | ✅ Erreur explicite listant les drivers disponibles. |
| DRV-3 | Copier `bridge/template` vers `bridge/drivers/test`, ne pas implémenter une fonction | ✅ Erreur au chargement indiquant la fonction manquante. |

## 5. Tablette et UI

| # | Scénario | Résultat attendu |
|---|---|---|
| UI-1 | `/races` | ✅ Tablette paysage, animation et prop, page Courses du réseau légal, URL `https://races.ls/races`. |
| UI-2 | Précédent / Suivant / Actualiser, Échap, bouton ✕ | ✅ Comportement de navigateur ; Échap ferme une modale avant la tablette. |
| UI-3 | `Config.UI.accentColor = '#3b82f6'` | ✅ Tous les verts deviennent bleus, en légal comme en fantôme. |
| UI-4 | `Config.Locale = 'en'` | ✅ UI et notifications en anglais. |
| UI-5 | Item tablette ox_inventory (`skulrag_races.openTablet`) | ✅ La tablette s'ouvre. |

## 6. Profils

| # | Scénario | Résultat attendu |
|---|---|---|
| PRO-1 | B ouvre Profil sans profil | ✅ Formulaire d'inscription. |
| PRO-2 | Pseudo trop court, trop long, ou caractères invalides | ✅ Message d'erreur traduit. |
| PRO-3 | C prend le même pseudo que B (légal) | ✅ « pseudo déjà pris ». |
| PRO-4 | B crée un profil illégal avec un autre pseudo | ✅ Les profils sont indépendants ; les stats légales n'apparaissent pas en illégal. |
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
| RT-11 | Créer un 11e itinéraire légal | ✅ Refus « limite atteinte » (`Config.Routes.maxPerPlayer`). |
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
| HI-4 | Historique illégal | ✅ Ne contient que les courses illégales. |

## 10. Courses fantômes (illégal)

| # | Scénario | Résultat attendu |
|---|---|---|
| IL-1 | B sans `ghost_usb` ouvre la tablette | ✅ Pas de bouton « Courses fantômes ». |
| IL-2 | `Config.Illegal.accessItem = false` | ✅ Bouton toujours visible. |
| IL-3 | B avec l'item, mauvais PIN 3 fois | ✅ Messages d'erreur, puis verrouillage temporaire (`pinLockoutSeconds`). |
| IL-4 | Bon PIN | ✅ Thème sombre, URL `.onion`, pages Courses / Historique / Profil ; **pas** de Gestion. |
| IL-5 | B jette l'item pendant que le réseau est ouvert, puis agit | ✅ Retour au réseau légal (« item requis »). |
| IL-6 | Inactivité > `unlockMinutes` | ✅ PIN redemandé. |
| IL-7 | B (sans profil illégal) va sur Courses | ✅ Invitation à créer un profil. |
| IL-8 | Appel RPC `manage:*` forgé par B | ✅ Refus « réservé au gérant ». |

## 11. Gestion (gérant A)

| # | Scénario | Résultat attendu |
|---|---|---|
| MG-1 | A ouvre Gestion | ✅ Onglet Statistiques par défaut : nombre de courses et d'itinéraires utilisables. |
| MG-2 | Basculer entre Top 3 points et Top 3 gains | ✅ Podium correct (les gains correspondent au total des prix attribués). |
| MG-3 | Onglet Itinéraire | ✅ Même éditeur que côté légal ; itinéraires partagés entre gérants ; « Planifier » crée une course illégale. |
| MG-4 | Modération : changer le PIN | ✅ L'ancien PIN est refusé et le nouveau accepté. |
| MG-5 | Liste des joueurs | ✅ Pseudo, badge **vert Autorisé** ou **rouge Banni** ; aucune identité (citizenid, nom RP) n'apparaît. |
| MG-6 | Bannir B jusqu'à demain | ✅ B voit une carte « banni jusqu'au… » et ne peut plus s'inscrire. |
| MG-7 | Bannir sans date | ✅ Ban définitif. |
| MG-8 | Débannir | ✅ B retrouve l'accès. |
| MG-9 | Date de fin de ban dépassée | ✅ Ban levé automatiquement. |

## 12. Non-régression UI (navigateur)

`cd web && npm run dev`, puis ouvrir `http://localhost:5173`. Le mock (`src/lib/mock.js`) permet de parcourir toutes les pages sans serveur (PIN `1234`, utilisateur gérant). À vérifier : aucune erreur dans la console et des mises en page correctes à 1280×720 et 1920×1080.
