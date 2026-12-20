# 💼 JobFlow — Suivi de candidatures

Un **kanban de candidatures d'emploi** simple, élégant et 100 % gratuit, conçu pour GitHub Pages.

Aucun serveur, aucune base de données : tout est **statique** et vos données restent **dans votre navigateur** (localStorage).

## ✨ Fonctionnalités

- 🔍 **Recherche d'offres intégrée** : LinkedIn, Remotive, Arbeitnow, Jobicy → import en 1 clic
- 🔗 **Résultats cliquables** : le titre, le bouton « ouvrir » et toute la ligne ouvrent l'annonce dans un nouvel onglet — on peut la lire avant de l'ajouter au kanban
- 🗂️ **Kanban à 4 étapes** : 📌 Nouvelles → 📨 Postulées → 🤝 Entretiens → 🗄️ Archivées
- 🖱️ **Glisser-déposer** des offres entre colonnes (ou boutons ← →)
- ➕ **Ajout / ✏️ édition** d'offre : titre, entreprise, ville, salaire, lien, notes
- 🔎 **Recherche instantanée** dans le kanban (titre, entreprise, ville, salaire, notes)
- 📊 **Statistiques cliquables** par statut (filtre en un clic)
- 💾 **Sauvegarde automatique** dans le navigateur (localStorage)
- 📤 **Export / 📥 Import JSON** — sauvegardez et restaurez vos données portablement
- 🌙 **Mode sombre / clair** (respecte aussi la préférence du système)
- 📱 **Responsive** : colonnes en 1, 2 ou 4 selon l'écran

## 🔍 Recherche d'offres — comment ça marche

GitHub Pages étant un hébergement 100 % statique (pas de serveur), la recherche s'effectue **directement depuis le navigateur**. État des sources vérifié le **14/12/2026** :

| Source | Accès | État constaté |
|---|---|---|
| **LinkedIn** | API « guest jobs » de LinkedIn, lue via un **proxy CORS** | L'endpoint fonctionne (10 offres réelles renvoyées pour « développeur python » à Montpellier) et le parseur extrait bien les 10 offres. En revanche **tous les proxys publics testés sont hors service** → il faut **votre** proxy (voir plus bas) |
| **Remotive** | API directe (CORS autorisé) | Répond, **mais ignore le paramètre `search`** : mêmes résultats pour « python » et pour une chaîne absurde → JobFlow **filtre désormais côté client** |
| **Arbeitnow** | API directe (CORS autorisé) | Répond, **mais ignore `search`** (300 offres renvoyées quelle que soit la requête) → filtrage côté client également |
| **Jobicy** | API directe (CORS autorisé) | Répond et **filtre correctement par `tag`**. L'endpoint `v2` est déprécié mais fonctionne encore |

Chaque résultat est **badgé avec sa source**, les doublons sont ignorés (comparaison sur URL canonique : les liens LinkedIn avec paramètres de tracking sont reconnus comme identiques), et les offres importées arrivent dans la colonne **📌 Nouvelles** avec l'URL d'origine.

### 🔵 LinkedIn : pourquoi il faut votre propre proxy

Le navigateur ne peut pas lire directement la réponse de LinkedIn : elle n'envoie pas d'en-tête `Access-Control-Allow-Origin`. Il faut donc un **proxy CORS**. JobFlow en utilisait trois, publics et gratuits : ils ne tiennent plus la route.

| Proxy public | Résultat du test |
|---|---|
| `corsproxy.io` | **HTTP 401** — une clé API payante est désormais obligatoire |
| `api.allorigins.win` | 502/522 ou 408 en général, 200 au mieux après **11 à 25 s** (l'ancien timeout de 10 s coupait donc la seule réponse utilisable) |
| autres (codetabs, cors.eu.org, isomorphic-git, thingproxy…) | 403 / 429 / 521 — bloqués ou saturés |

→ La solution durable, c'est **un proxy à vous** : un **Cloudflare Worker**, gratuit (100 000 requêtes/jour), déployé en 5 minutes. Le code prêt à coller est dans [`proxy/cloudflare-worker.js`](proxy/cloudflare-worker.js).

### 💻 Option sans aucun compte : le serveur local

Si tu utilises l'app depuis ton PC, le plus simple est le petit serveur fourni (Node 18+, zéro dépendance) :

```bash
node proxy/local-proxy.mjs --open     # → http://127.0.0.1:8787
```

ou double-clique **`demarrer-jobflow.cmd`**. L'app détecte le proxy automatiquement (route same-origin `/proxy/linkedin`) : la recherche LinkedIn fonctionne, sans compte, sans déploiement, sans dépendre d'un service tiers.

> ⚠️ Les données (localStorage) sont propres à chaque adresse : si tu avais déjà des offres sur `ilysoft51.github.io`, utilise **Exporter** là-bas puis **Importer** sur `http://127.0.0.1:8787`.

### 🛠️ Déployer votre proxy (5 minutes, gratuit, sans carte bancaire)

1. [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Worker**.
2. Collez le contenu de `proxy/cloudflare-worker.js`, puis **Deploy**.
3. Notez l'URL obtenue : `https://jobflow.<votre-compte>.workers.dev`.
4. Dans `app.js`, renseignez-la en haut du bloc « Proxys CORS » :
   ```js
   const CUSTOM_PROXY = 'https://jobflow.<votre-compte>.workers.dev/?url=';
   ```
5. Dans le Worker → **Settings → Variables**, ajoutez éventuellement `ALLOWED_ORIGINS` = l'origine exacte de votre site (`https://VOTRE-UTILISATEUR.github.io`). Par défaut le Worker accepte `*`.

Tant que ce proxy n'est pas configuré, **utilisez le bouton « Ouvrir sur LinkedIn »** de la fenêtre de recherche : il ouvre la recherche officielle LinkedIn dans un onglet (aucun proxy, aucune limite), et vous collez l'offre qui vous intéresse.

## ⚠️ Limitations à connaître

- L'endpoint LinkedIn utilisé est **non documenté** : il peut changer ou être bloqué sans préavis. LinkedIn renvoie aussi **429** au-delà d'une dizaine de requêtes rapprochées.
- Un scrape ne remplace pas une API officielle : pour un usage intensif, préférez une API sous licence (JSearch, Adzuna, France Travail).
- Remotive / Arbeitnow / Jobicy ne couvrent pas tout le marché français ; Jobicy et Remotive sont surtout « full remote ».
- Les données vivent dans **ce navigateur** : exportez régulièrement (bouton **Exporter**), un nettoyage du cache les efface.

## 🚀 Déploiement sur GitHub Pages

1. Créez un dépôt sur GitHub (public ou privé).
2. Poussez ce dossier à la racine du dépôt :
   ```bash
   git init -b main
   git add -A
   git commit -m "JobFlow : kanban de candidatures"
   git remote add origin https://github.com/VOTRE-UTILISATEUR/VOTRE-DEPOT.git
   git push -u origin main
   ```
3. Sur GitHub : **Settings → Pages** → Source : **Deploy from a branch** → branche `main`, dossier `/ (root)` → **Save**.
4. Votre site est en ligne en ~1 minute sur `https://VOTRE-UTILISATEUR.github.io/VOTRE-DEPOT/`.

> 💡 Pas besoin d'installer quoi que ce soit : le site fonctionne aussi en ouvrant simplement `index.html` dans un navigateur.

## 📁 Structure

```
├── index.html                  → structure de la page (header, stats, kanban, modales)
├── style.css                   → design (variables CSS, mode sombre, responsive)
├── app.js                      → logique (kanban, drag & drop, localStorage, recherche)
├── demarrer-jobflow.cmd        → lanceur Windows du serveur local
└── proxy/
    ├── cloudflare-worker.js    → proxy CORS à déployer (LinkedIn uniquement)
    └── local-proxy.mjs         → serveur local : fichiers + proxy LinkedIn (zéro dépendance)
```

## 🛠️ Tester en local

```bash
node proxy/local-proxy.mjs           # recommandé : http://127.0.0.1:8787 (recherche LinkedIn active)
```

ou, sans le proxy LinkedIn :

```bash
python3 -m http.server 8000
# puis ouvrir http://127.0.0.1:8000
```

## 📝 Correctifs du 14-15/12/2026

- **Annonces ouvertes avant import** : le titre des résultats de recherche est un lien (`target="_blank"`), un bouton « ouvrir » est ajouté à côté de « Ajouter », et cliquer sur la ligne (hors bouton) ouvre l'annonce. Le bouton « Ajouter » continue de fonctionner sans ouvrir d'onglet.
- **Serveur local `proxy/local-proxy.mjs`** + lanceur `demarrer-jobflow.cmd` : la recherche LinkedIn marche sans compte ni déploiement ; le proxy same-origin `/proxy/linkedin` est détecté automatiquement (et ignoré proprement sur GitHub Pages, où il renvoie 404).
- Messages d'erreur **avec la cause exacte** : `allorigins : HTTP 522`, `proxy local : requête bloquée (réseau ou CORS)`, `LinkedIn a répondu 429`…

- **Proxys interrogés en parallèle** (`Promise.any`) au lieu de l'être en séquence, avec un timeout porté à 25 s par proxy : au mieux une réponse en < 1 s, au pire plus d'attente inutile.
- `corsproxy.io` retiré (clé API obligatoire) et support d'un **proxy personnel** via la constante `CUSTOM_PROXY`.
- **Bouton « Ouvrir sur LinkedIn »** : recherche officielle dans un nouvel onglet, plan B garanti quand le proxy échoue.
- **Filtrage côté client** des résultats Remotive / Arbeitnow, qui ignorent le paramètre `search` (comparaison insensible aux accents et à la casse).
- Message d'erreur explicite, y compris le cas **HTTP 429** (limitation LinkedIn).
- Parseur LinkedIn **plus robuste** : ID du poste lu dans `data-entity-urn`, puis `data-job-id`, puis dans l'URL du lien.
- **Doublons ignorés** via URL canonique (paramètres de tracking `trk`, `refId`, `position`… neutralisés).
- Sécurité : identifiants échappés dans les attributs HTML (un import JSON malformé ne peut plus injecter de balises), `crypto.randomUUID()` remplacé par un fallback compatible `file://` et vieux navigateurs.
- Icône `fa-sparkles` (réservée à Font Awesome Pro) remplacée par `fa-wand-magic-sparkles`, qui s'affiche bien en version gratuite.
