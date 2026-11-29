# skulrag_races (Scroll down for english README)

![GitHub release (latest by date)](https://img.shields.io/github/v/release/Skulrag/skulrag_races)
![FiveM](https://img.shields.io/badge/FiveM-Resource-orange)
![Build](https://img.shields.io/github/actions/workflow/status/Skulrag/skulrag_races/release.yml?branch=main)

## 🚀 Présentation

**skulrag_races** est un script *FiveM* de courses pour serveurs roleplay. Il prend la forme d'une **tablette** (format paysage) affichant un **navigateur web** au style *glass*.

- **Réseau légal** (`races.ls`) : Courses, Itinéraires, Historique, Profil.
- **Réseau illégal « Courses fantômes »** (`ghost-races.onion`) : accessible avec un **item** (configurable) et un **code PIN**. Pages Courses, Historique, Gestion (réservée aux gérants), Profil.
- **Système de drivers** : le framework est abstrait dans `bridge/`. Le driver **Qbox (`qbx`)** est fourni.
- **Base de données auto-gérée** : les tables sont créées au démarrage et leur intégrité est vérifiée et réparée (colonnes, types, index).

### Fonctionnalités

| Domaine | Détail |
|---|---|
| Profils | Un profil légal et un profil illégal **dissociés**. Le pseudonyme est l'unique moyen d'identification. Stats : courses gagnées, argent gagné, points, meilleur temps de course, meilleur tour. |
| Itinéraires | Création à sa position : point de départ `#0`, puis checkpoints `#1…#X`. On peut déplacer un checkpoint, en supprimer plusieurs, afficher ou masquer le circuit en jeu (marqueurs persistants et texte 3D du numéro), valider, cloner, supprimer. En légal : **10 par joueur** (configurable), chacun ne voit que les siens. En illégal : gérés par les gérants. |
| Planification | Date, type (sprint / circuit avec nombre de tours), participants max (vide = illimité), place minimum pour marquer des points, lignes de cashprize optionnelles (seul le total est affiché sur l'annonce). |
| Courses | Inscription et désinscription tant qu'il reste des places. L'organisateur **démarre** la course une fois l'heure passée : GPS et marqueur vers la ligne de départ. Il donne ensuite le **GO** (compte à rebours). Il peut **terminer la course à tout moment** : les non-arrivés sont classés **DNF avec un temps de 0**. |
| Points | `N − place + 1` si la place est ≤ à la place minimum, sinon `0`. `N` = nombre d'inscrits. Ex. : 10 joueurs, min. 5e → 10, 9, 8, 7, 6, puis 0. |
| Historique | Tableau paginé (10 par page), recherche par itinéraire ou pseudonyme, page de détails (scores, cashprize, date, itinéraire). |
| Gestion (illégal) | **Statistiques** : nb de courses et d'itinéraires utilisables, top 3 des points et top 3 des gains. **Itinéraire** : gestion des itinéraires illégaux. **Modération** : changer le PIN, liste des joueurs (badge Autorisé / Banni), fiche d'un joueur (pseudonyme uniquement, jamais son identité), ban temporaire (date picker) ou définitif, déban. |

> 💰 Les cashprizes ne sont **pas** versés automatiquement : l'organisateur les distribue manuellement.

---

## 📦 Dépendances

- [`ox_lib`](https://github.com/overextended/ox_lib) (obligatoire)
- [`oxmysql`](https://github.com/overextended/oxmysql) (obligatoire)
- Un framework disposant d'un driver : [`qbx_core`](https://github.com/Qbox-project/qbx_core) est fourni.
- [`ox_inventory`](https://github.com/overextended/ox_inventory) (recommandé : vérification de l'item d'accès et item tablette)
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
4. Nommez au moins un gérant des courses fantômes (voir [Administration](#-administration)) et changez le PIN par défaut (`0000`).

> ⚠️ **Mise à jour depuis la v1** : le schéma a été entièrement revu (tables `skulrag_races_*`). Les anciennes données ne sont **pas migrées**.

### Items (ox_inventory)

Ajoutez dans `ox_inventory/data/items.lua` :

```lua
-- Item d'accès au réseau illégal (nom défini par Config.Illegal.accessItem)
['ghost_usb'] = {
    label = 'Clé USB chiffrée',
    weight = 50,
    stack = false,
},

-- Optionnel : ouvrir la tablette en utilisant un item
['race_tablet'] = {
    label = 'Tablette de course',
    weight = 500,
    stack = false,
    client = { export = 'skulrag_races.openTablet' },
},
```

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
| `Config.UI.legalDomain` / `illegalDomain` | `races.ls` / `ghost-races.onion` | Domaines affichés dans la barre d'adresse. |
| `Config.Illegal.accessItem` | `'ghost_usb'` | Item requis pour voir le bouton « Courses fantômes ». **`false` = aucun item requis**, le bouton est toujours affiché. |
| `Config.Illegal.unlockMinutes` | `10` | Durée de déverrouillage après un PIN correct (prolongée à chaque action). |
| `Config.Illegal.maxPinAttempts` / `pinLockoutSeconds` | `3` / `60` | Anti-bruteforce du PIN. |
| `Config.Illegal.pinMinLength` / `pinMaxLength` | `4` / `8` | Longueur du PIN (chiffres uniquement). |
| `Config.Profiles.pseudoMinLength` / `pseudoMaxLength` | `3` / `20` | Longueur du pseudonyme. |
| `Config.Routes.maxPerPlayer` | `10` | Itinéraires légaux par joueur. |
| `Config.Routes.maxIllegal` | `50` | Itinéraires illégaux (partagés entre gérants). |
| `Config.Routes.nameMaxLength` / `maxCheckpoints` | `40` / `100` | Limites d'un itinéraire. |
| `Config.Races.maxLaps` / `maxParticipants` / `maxCashprizeLines` | `50` / `64` / `20` | Limites du formulaire de planification. |
| `Config.Races.countdownSeconds` | `3` | Compte à rebours après le GO. |
| `Config.Races.checkpointRadius` | `12.0` | Rayon de validation d'un checkpoint (m). |
| `Config.Races.serverDistanceTolerance` | `40.0` | Tolérance anti-triche côté serveur (OneSync). `false` = désactivé. |
| `Config.Races.freezeDuringCountdown` / `freezeRadius` | `true` / `60.0` | Gel des véhicules proches de la ligne pendant le décompte. |
| `Config.History.pageSize` | `10` | Entrées par page d'historique. |

### `config/server.lua`

| Clé | Description |
|---|---|
| `ServerConfig.DefaultPin` | PIN initial, utilisé uniquement au premier démarrage. Ensuite, il se gère en jeu (Gestion > Modération) ou via `racesadmin pin`. |

### 🎨 Changer la couleur du thème

L'UI utilise une palette d'accent (nuances 50 → 950) **générée automatiquement** à partir de `Config.UI.accentColor`. Pour passer en bleu :

```lua
Config.UI.accentColor = '#3b82f6'
```

Toutes les nuances de vert (boutons, badges, fonds, réseau fantôme…) sont alors remplacées. Le blanc reste la couleur de base. Sans config (dev navigateur), les valeurs par défaut sont les variables `--accent-*` en tête de `web/src/styles.css`.

---

## 🛡️ Administration

Commande `racesadmin`, utilisable depuis la console serveur ou par les joueurs ayant l'ACE `command.racesadmin` :

```cfg
add_ace group.admin command.racesadmin allow
```

| Commande | Effet |
|---|---|
| `racesadmin manager add <identifiant> [label]` | Nomme un gérant des courses fantômes. Avec Qbox, l'identifiant est le **citizenid**. |
| `racesadmin manager remove <identifiant>` | Retire un gérant. |
| `racesadmin manager list` | Liste les gérants. |
| `racesadmin pin <nouveauPIN>` | Change le PIN du réseau illégal. |

Les gérants sont stockés dans la table `skulrag_races_managers`, qu'on peut aussi remplir directement en base.

### Exports

```lua
-- client
exports.skulrag_races:openTablet()
exports.skulrag_races:closeTablet()
exports.skulrag_races:isTabletOpen()

-- server
exports.skulrag_races:isManager(identifier)
exports.skulrag_races:addManager(identifier, label)
exports.skulrag_races:removeManager(identifier)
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
| `skulrag_races_settings` | Paramètres (PIN illégal). |
| `skulrag_races_managers` | Gérants des courses fantômes. |
| `skulrag_races_profiles` | Profils légaux et illégaux (pseudo, ban). |
| `skulrag_races_routes` | Itinéraires (départ, checkpoints, validé). |
| `skulrag_races_events` | Courses planifiées, en cours et terminées. Une copie de l'itinéraire est figée au moment de la planification. |
| `skulrag_races_entries` | Inscriptions et résultats (position, temps, meilleur tour, points, prix). |
| `skulrag_races_cashprizes` | Lignes de cashprize. |

Au démarrage, pour chaque table : `CREATE TABLE IF NOT EXISTS`, puis comparaison avec `INFORMATION_SCHEMA`. Les colonnes manquantes sont ajoutées, les types et la nullabilité sont corrigés, les index manquants sont créés. En cas d'échec, la ressource se désactive et l'erreur est affichée en console.

---

## 🧑‍💻 Développement

```bash
# UI (React 19 + Vite) – sortie dans html/
cd web
npm install
npm run dev      # navigateur, avec un backend simulé (src/lib/mock.js, PIN 1234)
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

- **Legal network** (`races.ls`): Races, Routes, History, Profile.
- **"Ghost races" illegal network** (`ghost-races.onion`): requires an **item** (configurable, `false` = none) and a **PIN code**. Pages: Races, History, Management (managers only), Profile.
- **Framework drivers** in `bridge/`. A **Qbox (`qbx`)** driver is included.
- **Self-managed database**: tables are created on start, and their integrity (columns, types, indexes) is checked and repaired.

Highlights:
- separate legal and illegal profiles identified by a nickname only;
- route editor (start `#0`, checkpoints `#1…#X`, move, multi-delete, persistent in-game preview with 3D numbers, validate, clone, delete; 10 legal routes per player by default);
- race planning (date, sprint/lap, max participants, points min place, optional cashprizes, only the total is shown);
- the organizer starts the race once its time has passed, then gives the GO;
- the organizer can **end the race at any time**: unfinished racers are DNF with a time of **0**;
- points = `N − place + 1` up to the min place, else 0;
- paginated and searchable history;
- management page: stats with top 3 points and top 3 earnings, illegal routes, moderation (PIN, players list, temporary or permanent bans, unban).

Cashprizes are paid **manually** by the organizer.

## 📦 Dependencies

`ox_lib`, `oxmysql`, a framework with a driver (`qbx_core` included). `ox_inventory` and OneSync are recommended.

## 🛠️ Installation

1. Extract the release into `resources/`, then `ensure skulrag_races` after its dependencies.
2. **No SQL import needed**: tables are created automatically. `skulrag_races.sql` is for reference only.
3. Add a manager (`racesadmin manager add <citizenid>`) and change the default PIN (`racesadmin pin <pin>`, default `0000`).
4. Optional ox_inventory items: `ghost_usb` (access item) and a tablet item using `client = { export = 'skulrag_races.openTablet' }` (see the French section).

> ⚠️ Upgrading from v1: the schema was fully redesigned and old data is **not migrated**.

## ⚙️ Configuration

See `config/shared.lua` (every option is commented) and the French table above. To re-theme the UI, set `Config.UI.accentColor` to any hex color: every accent shade is derived from it.

## 🔌 Adding a framework

Copy `bridge/template/` to `bridge/drivers/<name>/`, implement the listed functions and add both files to `fxmanifest.lua`. `Config.Framework = 'auto'` picks the first driver whose framework resource exists on the server.

## 🧑‍💻 Development & tests

`web/`: `npm run dev` (mock backend, PIN `1234`), `npm run build`, `npm run lint`, `npm test`.
`tests/`: `npm test` (Lua specs run with wasmoon).
Full test plan: [docs/TEST_PLAN.md](docs/TEST_PLAN.md).
