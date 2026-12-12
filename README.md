# skulrag_races (Scroll down for english README)

![GitHub release (latest by date)](https://img.shields.io/github/v/release/Skulrag/skulrag_races)
![FiveM](https://img.shields.io/badge/FiveM-Resource-orange)
![Build](https://img.shields.io/github/actions/workflow/status/Skulrag/skulrag_races/release.yml?branch=main)

## 🚀 Présentation

**skulrag_races** est un script *FiveM* de courses pour serveurs roleplay. Il prend la forme d'une **tablette** (format paysage) affichant un **navigateur web** au style *glass*.

- Pages **Courses, Itinéraires, Historique, Profil**, ouvertes à tous les joueurs (`races.ls`).
- **Courses fantômes** : n'importe quel organisateur peut protéger sa course par un **code PIN** au moment de la planifier. Les autres joueurs la voient **floutée avec un cadenas** tant qu'ils n'ont pas saisi le bon PIN.
- **Système de drivers** : le framework est abstrait dans `bridge/`. Le driver **Qbox (`qbx`)** est fourni.
- **Base de données auto-gérée** : les tables sont créées au démarrage et leur intégrité est vérifiée et réparée (colonnes, types, index).

### Fonctionnalités

| Domaine | Détail |
|---|---|
| Profils | Un profil par joueur ; le pseudonyme est l'unique moyen d'identification. Stats : courses gagnées, argent gagné, points, meilleur temps de course, meilleur tour. Liste paginée des **courses que j'ai organisées** (statut, PIN des courses fantômes). |
| Itinéraires | Création à sa position : point de départ `#0`, puis checkpoints `#1…#X`. On peut déplacer un checkpoint, en supprimer plusieurs, afficher ou masquer le circuit en jeu (marqueurs persistants et texte 3D du numéro), valider, cloner, supprimer. **10 par joueur** (configurable), chacun ne voit que les siens. |
| Planification | Date, type (sprint / circuit avec nombre de tours), participants max (vide = illimité), place minimum pour marquer des points, lignes de cashprize optionnelles (seul le total est affiché sur l'annonce), interrupteur **« Course fantôme »** avec son code PIN. |
| Courses | Inscription et désinscription tant qu'il reste des places. L'organisateur **démarre** la course une fois l'heure passée : GPS et marqueur vers la ligne de départ. Il donne ensuite le **GO** (compte à rebours). Il peut **terminer la course à tout moment** : les non-arrivés sont classés **DNF avec un temps de 0**. |
| Points | `N − place + 1` si la place est ≤ à la place minimum, sinon `0`. `N` = nombre d'inscrits. Ex. : 10 joueurs, min. 5e → 10, 9, 8, 7, 6, puis 0. |
| Courses fantômes | Dans **Courses**, une course fantôme est floutée avec un cadenas : un clic demande le PIN, ce qui la dévoile et permet de s'y inscrire. L'organisateur voit le PIN sur sa carte. L'organisateur et les inscrits voient toujours la course. Le déverrouillage est **enregistré en base** pour le personnage : il survit aux redémarrages. Anti-bruteforce : 3 essais puis 60 s de blocage (configurable). |
| Historique | Toutes les courses terminées, en tableau paginé (10 par page), avec recherche par itinéraire ou pseudonyme. Les courses fantômes sont **floutées avec un cadenas**, sauf pour leurs participants, leur organisateur et les joueurs qui les ont déverrouillées : un clic sur une ligne floutée demande le PIN (même anti-bruteforce) et ouvre les détails. Page de détails : scores, cashprize, date, itinéraire. |

> 💰 Les cashprizes ne sont **pas** versés automatiquement : l'organisateur les distribue manuellement.

---

## 📦 Dépendances

- [`ox_lib`](https://github.com/overextended/ox_lib) (obligatoire)
- [`oxmysql`](https://github.com/overextended/oxmysql) (obligatoire)
- Un framework disposant d'un driver : [`qbx_core`](https://github.com/Qbox-project/qbx_core) est fourni.
- [`ox_inventory`](https://github.com/overextended/ox_inventory) (optionnel : item tablette)
- OneSync (recommandé : contrôle anti-triche de la distance aux checkpoints)

---

## 🛠️ Installation

1. Téléchargez **skulrag_races_release.zip** depuis les [Releases](https://github.com/Skulrag/skulrag_races/releases) et décompressez-le dans `resources/`.
2. Dans le `server.cfg`, **après** les dépendances :
   ```cfg
   ensure ox_lib
   ensure oxmysql
   ensure qbx_core
   ensure skulrag_races
   ```
3. Démarrez le serveur. **Aucun import SQL n'est nécessaire** : la console affiche la vérification du schéma (`OK skulrag_races_…`, puis `database ready`). Le fichier `skulrag_races.sql` n'est fourni qu'à titre de référence.

> ⚠️ **Mise à jour depuis la v1** : le schéma a été entièrement revu (tables `skulrag_races_*`). Les anciennes données ne sont **pas migrées**.

### Item tablette (optionnel, ox_inventory)

Ajoutez dans `ox_inventory/data/items.lua` :

```lua
['race_tablet'] = {
    label = 'Tablette de course',
    weight = 500,
    stack = false,
    client = { export = 'skulrag_races.openTablet' },
},
```

### ⬆️ Mise à jour v2.0 → v2.1

La v2.1 **supprime** le réseau illégal séparé (item d'accès, PIN global, gérants, page Gestion, bans) au profit des **courses fantômes par PIN**.

- **Base de données** : rien à faire. Les colonnes `ghost` et `pin` sont ajoutées automatiquement à `skulrag_races_events` et la table `skulrag_races_unlocks` est créée. Les tables `skulrag_races_settings` / `skulrag_races_managers` et les colonnes de ban ne sont plus utilisées mais **ne sont pas supprimées** (vous pouvez les supprimer à la main). Les anciens profils, itinéraires et courses « illégaux » sont ignorés.
- **Commande `racesadmin`** et exports serveur `isManager` / `addManager` / `removeManager` : **supprimés**.
- **`config/server.lua`** : `ServerConfig.DefaultPin` est supprimé. Le fichier ne contient plus que `ServerConfig = {}`.
- **`config/shared.lua`** : si vous conservez votre config, appliquez ces changements.

  Dans `Config.UI`, remplacez `legalDomain` / `illegalDomain` par :
  ```lua
      domain = 'races.ls',        -- fake domain shown in the tablet address bar
  ```
  Remplacez **tout le bloc** `Config.Illegal = { ... }` par :
  ```lua
  -- Ghost races ("Courses fantômes"): any organizer can protect a race with a PIN when planning it.
  -- Other players see the race blurred until they enter the PIN (organizer and participants always see it).
  Config.GhostRaces = {
      pinMinLength = 4,
      pinMaxLength = 8,
      -- Wrong PIN attempts allowed before a temporary lockout (per player, all races combined).
      maxPinAttempts = 3,
      pinLockoutSeconds = 60,
  }
  ```
  Dans `Config.Routes`, supprimez la ligne `maxIllegal = 50,`.
---

## ⚙️ Configuration

### `config/shared.lua`

| Clé | Défaut | Description |
|---|---|---|
| `Config.Framework` | `'auto'` | `'auto'` (premier driver dont la ressource framework est présente sur le serveur) ou nom d'un driver (`'qbx'`). |
| `Config.Locale` | `'fr'` | `'fr'` ou `'en'` (notifications et UI). |
| `Config.Tablet.command` | `'races'` | Commande d'ouverture de la tablette (`false` = désactivée). |
| `Config.Tablet.keybind` | `false` | Touche par défaut, ex. `'F7'` (modifiable par le joueur). |
| `Config.Tablet.animation` | `true` | Prop et animation de tablette. |
| `Config.UI.accentColor` | `'#22c55e'` | **Couleur d'accent** (voir ci-dessous). |
| `Config.UI.domain` | `races.ls` | Domaine affiché dans la barre d'adresse. |
| `Config.GhostRaces.pinMinLength` / `pinMaxLength` | `4` / `8` | Longueur du PIN d'une course fantôme (chiffres uniquement). |
| `Config.GhostRaces.maxPinAttempts` / `pinLockoutSeconds` | `3` / `60` | Anti-bruteforce : essais autorisés avant un blocage temporaire (par joueur, toutes courses confondues). |
| `Config.Profiles.pseudoMinLength` / `pseudoMaxLength` | `3` / `20` | Longueur du pseudonyme. |
| `Config.Routes.maxPerPlayer` | `10` | Itinéraires par joueur. |
| `Config.Routes.nameMaxLength` / `maxCheckpoints` | `40` / `100` | Limites d'un itinéraire. |
| `Config.Races.maxLaps` / `maxParticipants` / `maxCashprizeLines` | `50` / `64` / `20` | Limites du formulaire de planification. |
| `Config.Races.countdownSeconds` | `3` | Compte à rebours après le GO. |
| `Config.Races.checkpointRadius` | `12.0` | Rayon de validation d'un checkpoint (m). |
| `Config.Races.serverDistanceTolerance` | `40.0` | Tolérance anti-triche côté serveur (OneSync). `false` = désactivé. |
| `Config.Races.freezeDuringCountdown` / `freezeRadius` | `true` / `60.0` | Gel des véhicules proches de la ligne pendant le décompte. |
| `Config.History.pageSize` | `10` | Entrées par page d'historique. |

### 🎨 Changer la couleur du thème

L'UI utilise une palette d'accent (nuances 50 → 950) **générée automatiquement** à partir de `Config.UI.accentColor`. Pour passer en bleu :

```lua
Config.UI.accentColor = '#3b82f6'
```

Toutes les nuances de vert (boutons, badges, fonds…) sont alors remplacées. Le blanc reste la couleur de base. Sans config (dev navigateur), les valeurs par défaut sont les variables `--accent-*` en tête de `web/src/styles.css`.

---

## 🧩 Exports

```lua
-- client
exports.skulrag_races:openTablet()
exports.skulrag_races:closeTablet()
exports.skulrag_races:isTabletOpen()
```

---
## 🔌 Drivers de framework

Tout le code dépendant du framework se trouve dans `bridge/drivers/<nom>/{server,client}.lua`. Chaque driver doit être déclaré dans `fxmanifest.lua`.

Pour ajouter un framework (ESX, QBCore…) :

1. Copiez `bridge/template/` vers `bridge/drivers/<nom>/`, puis ajoutez `bridge/drivers/<nom>/client.lua` et `server.lua` dans `fxmanifest.lua`, à côté de ceux de qbx.
2. Remplacez `'myframework'` par `<nom>` et `resource` par le nom de la ressource du framework.
3. Implémentez les fonctions :
   - **serveur** : `getIdentifier`, `getSourceFromIdentifier`, `isPlayerLoaded`, `hasItem`, `notify` ;
   - **client** : `isPlayerLoaded`, `notify`, `onPlayerLoaded`, `onPlayerUnloaded`.
4. Laissez `Config.Framework = 'auto'` ou forcez `'<nom>'`.

Le loader vérifie que toutes les fonctions requises existent. Si aucun driver n'est utilisable, la ressource s'arrête avec un message explicite.

---

## 🗄️ Base de données

| Table | Contenu |
|---|---|
| `skulrag_races_profiles` | Profils (pseudonyme). |
| `skulrag_races_routes` | Itinéraires (départ, checkpoints, validé). |
| `skulrag_races_events` | Courses planifiées, en cours et terminées (`ghost` / `pin` pour les courses fantômes). Une copie de l'itinéraire est figée au moment de la planification. |
| `skulrag_races_entries` | Inscriptions et résultats (position, temps, meilleur tour, points, prix). |
| `skulrag_races_cashprizes` | Lignes de cashprize. |
| `skulrag_races_unlocks` | Courses fantômes déverrouillées par PIN, par personnage (conservées après un redémarrage ; supprimées si la course est annulée). |

Au démarrage, pour chaque table : `CREATE TABLE IF NOT EXISTS`, puis comparaison avec `INFORMATION_SCHEMA`. Les colonnes manquantes sont ajoutées, les types et la nullabilité sont corrigés, les index manquants sont créés. Rien n'est jamais supprimé. En cas d'échec, la ressource se désactive et l'erreur est affichée en console.

---

## 🧑‍💻 Développement

```bash
# UI (React 19 + Vite) – sortie dans html/
cd web
npm install
npm run dev      # navigateur, avec un backend simulé (src/lib/mock.js, course fantôme « Tunnel Run » : PIN 1234)
npm run build
npm run lint
npm test         # vitest

# Tests Lua (logique, schéma, bridge, RPC) – sans serveur FiveM
cd tests
npm install
npm test
npm run gen:sql  # régénère skulrag_races.sql depuis server/db.lua
```

Le plan de tests complet (automatisés et manuels en jeu) se trouve dans [docs/TEST_PLAN.md](docs/TEST_PLAN.md).

---

# skulrag_races (ENGLISH)

## 🚀 Overview

**skulrag_races** is a roleplay racing script for *FiveM*. It is a **landscape tablet** showing a *glass*-style **web browser**:

- Pages **Races, Routes, History, Profile**, open to every player (`races.ls`).
- **Ghost races**: any organizer can protect a race with a **PIN code** when planning it. Other players see it **blurred with a padlock** until they enter the right PIN, in **Races** and in **History**. Unlocks are stored in the database (`skulrag_races_unlocks`) and survive restarts.
- **Framework drivers** in `bridge/`. A **Qbox (`qbx`)** driver is included.
- **Self-managed database**: tables are created on start, and their integrity (columns, types, indexes) is checked and repaired.

Highlights:
- one profile per player, identified by a nickname only, with the paginated list of the races I organized;
- route editor (start `#0`, checkpoints `#1…#X`, move, multi-delete, persistent in-game preview with 3D numbers, validate, clone, delete; 10 routes per player by default);
- race planning (date, sprint/lap, max participants, points min place, optional cashprizes, only the total is shown, optional **ghost race** switch with its PIN);
- the organizer starts the race once its time has passed, then gives the GO;
- the organizer can **end the race at any time**: unfinished racers are DNF with a time of **0**;
- points = `N − place + 1` up to the min place, else 0;
- paginated and searchable history; ghost races are blurred except for their participants and organizer.

Cashprizes are paid **manually** by the organizer.

## 📦 Dependencies

`ox_lib`, `oxmysql`, a framework with a driver (`qbx_core` included). OneSync is recommended, `ox_inventory` is optional (tablet item).

## 🛠️ Installation

1. Extract the release into `resources/`, then `ensure skulrag_races` after its dependencies.
2. **No SQL import needed**: tables are created automatically. `skulrag_races.sql` is for reference only.
3. Optional ox_inventory tablet item using `client = { export = 'skulrag_races.openTablet' }` (see the French section).

> ⬆️ **Upgrading from v2.0**: the separate illegal network (access item, global PIN, managers, Management page, bans, `racesadmin`) is removed in favour of per-race ghost PINs. The DB is migrated automatically (new `skulrag_races_unlocks` table, nothing is dropped). In `config/shared.lua`, replace `Config.UI.legalDomain` / `illegalDomain` with `domain`, replace `Config.Illegal` with `Config.GhostRaces` and remove `Config.Routes.maxIllegal` (exact blocks in the French section). `ServerConfig.DefaultPin` is removed.

> ⚠️ Upgrading from v1: the schema was fully redesigned and old data is **not migrated**.

## ⚙️ Configuration

See `config/shared.lua` (every option is commented) and the French table above. To re-theme the UI, set `Config.UI.accentColor` to any hex color: every accent shade is derived from it.

## 🔌 Adding a framework

Copy `bridge/template/` to `bridge/drivers/<name>/`, implement the listed functions and add both files to `fxmanifest.lua`. `Config.Framework = 'auto'` picks the first driver whose framework resource exists on the server.

## 🧑‍💻 Development & tests

`web/`: `npm run dev` (mock backend, ghost race PIN `1234`), `npm run build`, `npm run lint`, `npm test`.
`tests/`: `npm test` (Lua specs run with wasmoon).
Full test plan: [docs/TEST_PLAN.md](docs/TEST_PLAN.md).
