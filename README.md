# 💼 JobFlow — Suivi de candidatures

Un **kanban de candidatures d'emploi** simple, élégant et 100 % gratuit, conçu pour GitHub Pages.

Aucun serveur, aucune base de données : tout est **statique** et vos données restent **dans votre navigateur** (localStorage).

## ✨ Fonctionnalités

- 🔍 **Recherche LinkedIn intégrée** : mots-clés, ville, distance (km), date de publication → résultats importables en 1 clic
- 🗂️ **Kanban à 4 étapes** : 📌 Nouvelles → 📨 Postulées → 🤝 Entretiens → 🗄️ Archivées
- 🖱️ **Glisser-déposer** des offres entre colonnes (ou boutons ← →)
- ➕ **Ajout / ✏️ édition** d'offre : titre, entreprise, ville, salaire, lien, notes
- 🔎 **Recherche instantanée** dans le kanban (titre, entreprise, ville, salaire, notes)
- 📊 **Statistiques cliquables** par statut (filtre en un clic)
- 💾 **Sauvegarde automatique** dans le navigateur (localStorage)
- 📤 **Export / 📥 Import JSON** — sauvegardez et restaurez vos données portablement
- 🌙 **Mode sombre / clair** (respecte aussi la préférence du système)
- 📱 **Responsive** : colonnes en 1, 2 ou 4 selon l'écran

### 🔍 Recherche d'offres — comment ça marche

GitHub Pages étant un hébergement 100 % statique (pas de serveur), la recherche s'effectue **directement depuis le navigateur**. Quatre sources sont proposées :

| Source | Accès | Particularités |
|---|---|---|
| **LinkedIn** | via **proxys CORS publics** (allorigins, corsproxy.io, avec tentatives multiples) | Filtres complets (ville, distance, date) — **fragile** : dépend de la disponibilité des proxys et de la tolérance de LinkedIn |
| **Remotive** | API directe (CORS autorisé) | Offres à distance, salaire, recherche par mot-clé |
| **Arbeitnow** | API directe (CORS autorisé) | Offres principalement en Europe/Allemagne |
| **Jobicy** | API directe (CORS autorisé) | Offres à distance, salaire min/max |

⚠️ **Limitations à connaître** :
- LinkedIn passe par des proxys publics **gratuits et non garantis** : il peut échouer ou renvoyer 0 résultat selon l'heure et le blocage de LinkedIn — dans ce cas, **changez de source** (Remotive, Arbeitnow, Jobicy) ou ajoutez manuellement.
- Les autres sources appellent directement leur API : **fiables**, mais avec leurs propres couvertures géographiques.
- Chaque résultat est **badgé avec sa source**, les doublons sont automatiquement ignorés, et les offres importées arrivent dans la colonne **📌 Nouvelles** avec l'URL d'origine.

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
├── index.html   → structure de la page (header, stats, kanban, modale)
├── style.css    → design (variables CSS, mode sombre, responsive)
└── app.js       → logique (kanban, drag & drop, localStorage, export/import)
```

## 🛠️ Tester en local

```bash
python3 -m http.server 8000
# puis ouvrir http://127.0.0.1:8000
```
