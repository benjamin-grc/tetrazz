# Tetrazz

Un jeu de blocs jazz avec la maniabilité des jeux compétitifs modernes. Chaque ligne effacée joue un accord en do majeur. Plus l'attaque est forte, plus l'accord est riche, et sa couleur passe aux lignes suivantes.

Le jeu tient dans quatre fichiers statiques, sans dépendance ni étape de compilation. Il tourne dans n'importe quel navigateur récent, au clavier ou au doigt. Il est hébergé sur Cloudflare, et le classement en ligne est sur Supabase.

## Jouer en local

Ouvre `public/index.html` dans un navigateur. Sans configuration, les records restent sur l'appareil.

## Le jeu

- **Modes** : Marathon (le niveau monte toutes les 10 lignes) et 40 lignes (au chrono).
- **Maniabilité** :
  - rotation SRS avec rotation à 180° ;
  - tirage par sac de 7, réserve, 5 pièces d'aperçu et pièce fantôme ;
  - délai de verrouillage de 500 ms, que les mouvements relancent jusqu'à 15 fois ;
  - DAS, ARR et vitesse de chute douce réglables ;
  - touches réassignables.
- **Score** : barème officiel, avec T-spin, T-spin mini, back-to-back, combos et perfect clear.
- **Statistiques** : attaque totale, APM et PPS.

### Attaque

| Coup | Lignes envoyées |
|---|---|
| Double, triple, quadruple | 1, 2, 4 |
| T-spin simple, double, triple | 2, 4, 6 |
| T-spin mini double | 1 |
| Back-to-back | +1 |
| Combo | × (1 + 0,25 × combo) |
| Perfect clear | +10 |

### Touches par défaut

| Action | Touche |
|---|---|
| Déplacer | ← → |
| Chute douce, chute instantanée | ↓, Espace |
| Rotation horaire | ↑ ou X |
| Rotation anti-horaire | Ctrl, ou W sur un clavier AZERTY (Z en QWERTY) |
| Rotation 180° | Q sur un clavier AZERTY (A en QWERTY) |
| Réserve | C ou Maj |
| Recommencer, pause, son | R, Échap, M |

Sur écran tactile :
- glisse pour déplacer la pièce ;
- touche la moitié gauche ou droite du plateau pour tourner ;
- lance vers le bas pour poser, vers le haut pour mettre en réserve.

## La musique

Tous les sons sont synthétisés en direct avec la Web Audio API.

- **Accords** : chaque ligne joue un accord au piano électrique. Sa richesse suit la jauge « Couleur », de l'accord de deux notes à la treizième, avec un accord altéré sur le V. L'attaque la remplit, et elle s'estompe d'un cran toutes les 3 secondes.
- **Grille** : en combo, les accords descendent le cycle des quintes : I, IV, viiø, iii, vi, ii, V.
- **Conduite des voix** : chaque accord est placé au plus près du précédent, comme sous les doigts d'un pianiste.
- **Cadence** : quand un combo s'arrête, la phrase se résout sur Do. Après un combo court, c'est un V–I. À partir de 4 lignes, c'est un ii–V–I, avec une substitution tritonique quand la couleur est haute.
- **Swing** : tout est calé sur la grille swing, à 150 BPM, plus 5 BPM par niveau en marathon. Les accords tombent sur la croche swing suivante, la batterie sur le triolet suivant.
- **Batterie** : chaque pièce posée joue la ride, le charleston ou les balais selon l'endroit de la mesure où elle tombe. Une grosse attaque déclenche une cymbale crash.
- **Arpèges** : après une combinaison, le piano part parfois en arpèges.

## Structure

```
public/            le site publié
  index.html
  style.css
  tetrazz.js       moteur, harmonie, son, interface, classement
  config.js        réglages du classement (réécrit au déploiement)
scripts/
  config.mjs       écrit public/config.js à partir des variables de build
supabase/
  schema.sql       base du classement en ligne
wrangler.jsonc     configuration Cloudflare
```

## Mettre en ligne avec Cloudflare

Cloudflare sert le dossier `public/` comme site statique, avec Workers et ses fichiers statiques. Les requêtes vers ces fichiers sont gratuites et illimitées. Le dépôt GitHub peut rester privé.

1. Dans le tableau de bord Cloudflare, ouvre **Workers & Pages**, clique sur **Create application**, puis choisis **GitHub**.
2. Autorise l'application Cloudflare sur GitHub. Tu peux lui donner accès à ce seul dépôt.
3. Choisis le dépôt `tetrazz`, puis règle le projet :
   - **Nom du projet** : `tetrazz`, le même que dans `wrangler.jsonc`, sinon le build échoue ;
   - **Build command** : `node scripts/config.mjs` ;
   - **Deploy command** : `npx wrangler deploy`, la valeur par défaut.
4. Clique sur **Save and Deploy**. Le jeu est servi à l'adresse `tetrazz.<ton-sous-domaine>.workers.dev`. Tu peux ensuite y brancher ton propre nom de domaine.

Ensuite, chaque push sur `main` redéploie le jeu.

## Classement en ligne avec Supabase

Le classement garde le meilleur temps aux 40 lignes et le meilleur score marathon de chaque pseudo.

1. Crée un projet gratuit sur [supabase.com](https://supabase.com).
2. Dans **SQL Editor**, colle le contenu de `supabase/schema.sql`, puis clique sur **Run**. Le script peut être relancé sans risque.
3. Dans les réglages du projet, copie l'URL du projet (`https://xxxx.supabase.co`) et la clé **publishable** (`sb_publishable_…`). La clé secrète ne doit jamais se retrouver dans le jeu, et le build la refuse.
4. Dans Cloudflare, ouvre le Worker `tetrazz`, puis **Settings → Build**. Dans **Variables and secrets**, la partie des variables de build, ajoute :
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`

   Ce ne sont pas des variables d'exécution : le script de build les lit pour écrire `config.js`.
5. Relance un déploiement, en poussant un commit ou depuis l'onglet **Deployments**. Quand le bouton **Classement** apparaît dans le menu du jeu, la connexion fonctionne.

La clé publishable est faite pour être visible dans le navigateur. Ce sont les règles de `schema.sql` qui protègent la base : tout le monde peut lire et ajouter des scores, personne ne peut les modifier ni les effacer.

### Modération et limites

- **Modérer** : un score se supprime dans Supabase, depuis **Table Editor**, table `scores`.
- **Triche** : le jeu tourne dans le navigateur, donc un faux score reste possible. La base refuse les valeurs impossibles :
  - plus de 15 pièces par seconde ;
  - 40 lignes en moins de 10 secondes ;
  - un score hors de portée ;
  - plus d'un envoi par pseudo toutes les 15 secondes.
- **Pseudos** : ils ne sont pas réservés.
- **Mise en pause** : un projet Supabase gratuit se met en pause après environ une semaine sans activité. **Resume project**, dans le tableau de bord, le relance avec ses données.
