## Tetrazz ##

Un jeu de blocs avec la maniabilité des jeux compétitifs modernes. Chaque ligne effacée joue un accord en do majeur. Plus l'attaque est forte, plus l'accord est riche, et sa couleur passe aux lignes suivantes.

Le site est statique, sans étape de compilation, et hébergé sur Cloudflare. Les comptes joueurs, les parties et le classement sont stockés sur Supabase.

## Le site

| Adresse | Page |
|---|---|
| `/` | Accueil : les trois modes, tes records, les dernières parties et le haut du classement |
| `/classement` | Classement 40 lignes et Blitz, avec le meilleur résultat de chaque joueur |
| `/40-lignes`, `/blitz`, `/zen` | Le jeu |
| `/profil` | Connexion, choix du pseudo, records, statistiques, dernières parties, réglages, suppression du compte |
| `/joueur/<pseudo>` | Profil public d'un joueur |

Le design est celui d'un site de communauté classique, dans l'esprit de Mathraining :
- une barre grise pleine largeur ;
- des panneaux encadrés à en-tête bleu clair ;
- des tableaux compacts ;
- des pseudos colorés selon le titre du joueur.

La police est Ubuntu, sans aucun arrondi. Le « azz » du logo est en Monocraft, une police pixel sous licence libre SIL OFL, servie depuis `public/fonts` avec sa licence. Le thème suit l'appareil, et le lien en pied de page permet de forcer le thème clair ou le thème sombre.

## Les titres

Le record aux 40 lignes donne au joueur un titre, la couleur de son pseudo et une pièce dessinée devant son pseudo, partout sur le site. Chaque titre prend la couleur de sa pièce.

| Titre | Pièce et couleur | Record 40 lignes |
|---|---|---|
| Initié | jaune, comme le O | aucun, ou 3:00 et plus |
| Apprenti | orange, comme le L | sous 3:00 |
| Adepte | vert, comme le S | sous 2:00 |
| Expert | cyan, comme le I | sous 1:20 |
| Vétéran | bleu, comme le J | sous 1:00 |
| Maître | rouge, comme le Z | sous 0:40 |
| Grand Maître | violet, comme le T | sous 0:30 |

Les seuils sont dans la constante `TITLES` de `public/js/site.js`.

## Les modes

- **40 lignes** : efface 40 lignes le plus vite possible. La gravité est fixe.
- **Blitz** : deux minutes pour marquer le plus de points. Le niveau monte toutes les 8 lignes, et il accélère la chute et multiplie le score.
- **Zen** : ni chrono ni fin. Si la pile déborde, elle s'efface et la partie continue. La partie est gardée sur l'appareil et reprend où tu l'as laissée. Le niveau atteint est aussi enregistré dans le profil.

## Le jeu

- **Maniabilité** :
  - rotation SRS avec rotation à 180° ;
  - tirage par sac de 7, réserve, 5 pièces d'aperçu et pièce fantôme ;
  - délai de verrouillage de 500 ms, que les mouvements relancent jusqu'à 15 fois ;
  - DAS, ARR et vitesse de chute douce réglables dans le profil ;
  - piano affiché ou masqué pendant la partie, au choix dans le profil ;
  - touches réassignables.
- **Score** : barème officiel, avec T-spin, T-spin mini, back-to-back, combos et perfect clear.
- **Statistiques** : attaque, APM et PPS.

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
| Commencer, recommencer, pause, son | Entrée, R, Échap, M |

Sur écran tactile :
- glisse pour déplacer la pièce ;
- touche la moitié gauche ou droite du plateau pour tourner ;
- lance vers le bas pour poser, vers le haut pour mettre en réserve.

## La musique

Tous les sons sont synthétisés en direct avec la Web Audio API.

- **Notes et accords** : une ligne seule joue une note au piano électrique. Chaque ligne effacée aussitôt après joue la note suivante de la gamme : la série monte degré par degré, et l'accord s'enrichit jusqu'à la 10e ligne d'affilée.

  | Ligne d'affilée | Ce que joue le piano | Avec des simples |
  |---|---|---|
  | 1 | une note | Do |
  | 2 | la note suivante | Ré |
  | 3 et 4 | l'accord sans quinte : fondamentale, tierce, septième | Mi m7, Fa maj7 |
  | 5 | + la neuvième | Sol 9 |
  | 6 | + la treizième | La m11 |
  | 7 | + la quinte | Si ø11 |
  | 8 à 10 | l'accord complet, avec la onzième | Do maj13, Ré m13, Mi m11 |

  Une extension qui frotterait, un demi-ton au-dessus d'une note de l'accord, est remplacée par la onzième ou laissée de côté. La ♭13 est toujours laissée de côté.
- **Accord de référence** : chaque attaque a son accord.
  - Les petites attaques partent de lui pour monter la gamme. Une ligne de la série joue l'accord de référence de son attaque, monté d'autant de degrés que la série compte de lignes avant elle : un double en 3e ligne part de La et joue Do.
  - Les grosses attaques jouent leur accord tel quel, complet, où qu'elles tombent dans la série. Il est frappé deux ou trois fois sur les croches swing, comme un « hit » de big band, la dernière frappe tenue. À l'écran, le plateau entier s'illumine, tremble en quelques rebonds, et le nom de l'attaque s'affiche en grand.

  | Attaque | Accord |
  |---|---|
  | Simple | part de Do |
  | Double | part de La |
  | Triple | part de Ré |
  | T-spin mini | part de Mi |
  | T-spin simple | part de Fa |
  | Quadruple | Sol 13, frappé deux fois |
  | T-spin double | Mi♭ maj13 (gamme de do mineur), frappé deux fois |
  | T-spin triple | La♭ maj13♯11 (gamme de do mineur), frappé trois fois |
  | Perfect clear | Do maj13, frappé trois fois |

  Les accords sont définis dans `REF`, `STEPS` et `BIG`, dans `public/js/jeu.js`.
- **Registre** : tout reste dans le médium. Les notes seules tournent autour du do du milieu. Dans les accords, la fondamentale est la note la plus grave, une octave plus bas, et rien ne monte au-dessus du fa aigu (Fa5). Voir `voiceRoot`.
- **Jauge Série** : elle montre où en est la série de lignes, et se remplit à la 10e.
- **Fin de série** : quand une série d'au moins trois lignes s'arrête, l'accord de Do se pose doucement.
- **Conduite des voix** : chaque accord est placé au plus près du précédent, comme sous les doigts d'un pianiste.
- **À l'écran** : en combo, un compteur grossit à côté du plateau, et le contour du plateau prend la couleur vert d'eau, de plus en plus épais.
- **Swing** : les accords sont calés sur une grille swing à 150 BPM, qui accélère avec le niveau en Blitz. Chaque accord tombe sur la croche swing suivante.
- **Baguettes** : chaque pièce posée fait un « clac » discret de baguettes, comme un batteur qui les frappe l'une contre l'autre. Le clac est plus net pour une chute instantanée, et le décompte de départ se fait aussi aux baguettes. Le curseur Baguettes des réglages règle son volume.
- **Chute instantanée** : le clac part tout de suite, hors grille swing. À l'écran, une traînée suit la pièce et le plateau tressaille légèrement, sauf si l'appareil demande moins d'animations.

## Structure

```
public/                 les fichiers du site, servis tels quels
  index.html            les pages (une seule page HTML, adresses gérées par site.js)
  style.css
  js/jeu.js             le jeu : moteur, maniabilité, harmonie, son, rendu
  js/site.js            le site : navigation, accueil, classement, comptes, profils
  js/moteur.js          les règles sans affichage (module), pour le bot et le futur versus
  js/bot.js             le bot (module), voir « Le bot »
  vendor/supabase.js    client Supabase 2.119.0, copié tel quel (licence MIT à côté)
  fonts/                Ubuntu et Monocraft, avec leurs licences
  icons/, og.png        icônes de l'application et image d'aperçu des liens partagés
  manifest.webmanifest  pour installer le site comme une application sur téléphone
  robots.txt, _headers  consignes aux moteurs de recherche, durée de cache des fichiers
src/worker.js           le Worker devant les pages (voir ci-dessous)
scripts/build.mjs       lancé avant chaque déploiement : réglages Supabase, empreintes des fichiers
supabase/schema.sql     tables, règles d'accès, vues de classement, suppression de compte
supabase/email-code.html  modèle d'e-mail avec le code de connexion
wrangler.jsonc          configuration Cloudflare
tests/                  tests automatiques (voir Tests)
tools/                  banc d'essai du bot et page « Labo du bot »
package.json            outils : Wrangler et Playwright, scripts npm
.github/workflows/      tests et déploiement à chaque envoi sur main
```

### Le Worker

Les fichiers (JS, CSS, polices, images) partent directement. Les pages passent d'abord par `src/worker.js`, qui :

- redirige `www.tetrazz.com` et l'adresse en workers.dev vers `tetrazz.com` ;
- donne à chaque page son titre, sa description, son adresse de référence et son aperçu de partage (Open Graph), et affiche directement la bonne vue, avant même le JavaScript ;
- remplit les pages joueur depuis Supabase : « Lina · Maître · Tetrazz », records et nombre de parties ;
- répond 404 aux adresses qui n'existent pas, et aux joueurs inconnus ;
- ajoute une empreinte (`?v=…`) aux fichiers appelés par la page : ils restent un an en cache, et l'adresse change dès que leur contenu change ;
- ajoute les en-têtes de sécurité, dont une politique de contenu qui n'autorise que les scripts du site et Supabase ;
- sert `/config.js`, les réglages Supabase lus par le site, tirés des variables de build ;
- génère `/sitemap.xml`, avec les pages des joueurs classés.

C'est aussi là que viendront la validation des scores côté serveur, le versus classé et l'abonnement.

Les titres des pages sont écrits deux fois, dans `src/worker.js` et dans `PAGE_TITLES` de `public/js/site.js` (pour la navigation sans rechargement), tout comme les seuils des titres de joueur : il faut garder les deux identiques.
```

## Le bot

Le futur mode versus se jouera d'abord contre un bot maison. Il est écrit en deux modules, sans affichage, qui tournent aussi bien dans le navigateur que dans Node :

- `public/js/moteur.js` : les règles de `jeu.js` (SRS et 180°, sac de 7, réserve, T-spins, barème d'attaque, combos, B2B, perfect clear), plus les lignes de déchets du versus. Les annulations d'attaque se font comme en ligne : l'attaque efface d'abord les déchets en attente, le reste part chez l'adversaire. Après 100 pièces, la fin de partie commence (attaque multipliée et une ligne de déchets toutes les 3 pièces) pour qu'un duel entre bots finisse toujours.
- `public/js/bot.js` : le bot. Il trouve toutes les positions atteignables de la pièce (y compris glissées sous un surplomb et T-spins), note chaque plateau avec des poids réglables (`POIDS`, repris de Cold Clear : hauteur, relief, cavités, puits, emplacements de T-spin, valeur de chaque type de ligne…), et cherche plusieurs pièces à l'avance (recherche en faisceau, avec la réserve). Deux réglages fixent sa force : `profondeur` (pièces regardées à l'avance) et `largeur` (pistes gardées) ; `NIVEAUX` en donne quatre, de Rapide (moins d'1 ms par pièce) à Maximum (20 ms). Pour aller vite, la recherche des positions utilise des « cartes de collision » en bits, comme Cold Clear 2 : une pièce tombe d'un coup au lieu de descendre ligne par ligne.

**Force entre 0 et 1.** `reglageForce(f)` donne les réglages d'un bot de force f, pour le futur mode versus : vision (2 à 5 pièces à l'avance, 2 à 24 pistes), technique (T-spins, back-to-back et puits absents à 0, complets dès 0,6), gaffes (un des 3 coups qui semblent bons sur le moment, 20 % des coups à 0, jamais à 1), réserve (un coup sur trois à 0, toujours dès 0,3) et vitesse conseillée contre un humain (0,5 à 3 pièces par seconde). `eloDeForce(f)` et `forceDeElo(elo)` passent de l'un à l'autre, avec l'échelle mesurée par `tools/echelle.mjs` (tournoi de 480 parties entre forces voisines) et ancrée sur Cold Clear 2 à 20 ms par pièce = 2000 :

| Force | 0 | 0,1 | 0,2 | 0,3 | 0,4 | 0,5 | 0,6 | 0,7 | 0,8 | 0,9 | 1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Elo | 659 | 1066 | 1196 | 1668 | 1678 | 1752 | 1995 | 2039 | 2098 | 2169 | 2179 |

Les écarts sont connus à ±100 près environ. La courbe a deux marches, là où le bot passe à 3 puis 4 pièces de vision (forces 0,3 et 0,6) : pour viser un Elo, passer par `forceDeElo`. Le banc d'essai joue au tour par tour, donc cet Elo ne mesure que la qualité des coups, pas la vitesse. C'est une échelle provisoire, à recaler sur des parties contre des humains.

Une ouverture en perfect clears a été essayée puis retirée (commit 44fe6be) : seul, le bot en réussissait dans 43 parties sur 60 dès les 30 premières pièces, mais en duel elle n'apportait rien (51 % contre lui-même, 45 – 35 contre Cold Clear 2 au lieu de 52 – 28), le premier perfect clear arrivant trop tard (18e pièce en moyenne).

Pour l'essayer :

- `npm run banc -- solo --pieces 300 --parties 3` : le bot joue seul, sans écran, et donne attaque par pièce, T-spins, quadruples, hauteur max ;
- `node tools/build-labo.mjs` (avec `--cc2 cold_clear_2.wasm` pour y inclure Cold Clear 2, voir plus bas) écrit `dist/labo-bot.html`, une page qui fait jouer deux bots en direct : on voit chaque pièce tourner, glisser et tomber, avec la musique du jeu (le code du son est repris de `jeu.js`, entre les marqueurs `son:début` et `son:fin`). On y règle les niveaux, la vitesse et les poids, et des séries rapides estiment l'écart d'Elo.

### Se mesurer à Cold Clear

[Cold Clear](https://github.com/MinusKelvin/cold-clear) et [Cold Clear 2](https://github.com/MinusKelvin/cold-clear-2), de MinusKelvin, sont les bots open source de référence. Ils parlent le [Tetris Bot Protocol](https://github.com/tetris-bot-protocol/tbp-spec) (TBP) : notre moteur leur envoie l'état du joueur, ils répondent par un coup. Notre moteur reste l'arbitre : il vérifie chaque coup avec nos règles et compte lui-même T-spins, attaque et déchets. Leurs règles sont les nôtres (SRS, apparition, T-spins), sauf la rotation à 180°, qu'ils n'utilisent pas. Pendant les essais, aucun de leurs coups n'a été refusé.

- `tools/tbp-conv.mjs` : conversions entre notre moteur et le TBP ;
- `tools/tbp.mjs` : lance un bot TBP dans son propre processus et le fait jouer ;
- `tools/duel-tbp.mjs` : duels sans écran, par exemple `node tools/duel-tbp.mjs --bot …/cold-clear-2 --ms 20 --niveau Fort --parties 20` (`--ms` : temps de réflexion du bot externe par pièce).

Pour les compiler (Rust) :

```
git clone https://github.com/MinusKelvin/cold-clear-2 && cd cold-clear-2 && cargo build --release
# Cold Clear 1 : cargo build --release -p cc-tbp (en retirant cc-client du workspace si gitlab.com est injoignable)
```

Dans le labo, Cold Clear 2 tourne aussi dans le navigateur, compilé en WebAssembly (440 Ko) et lancé dans un worker. `tools/cold-clear-2-web.patch` lui ajoute une petite interface WebAssembly (sans wasm-bindgen) :

```
cd cold-clear-2 && git apply …/tetrazz/tools/cold-clear-2-web.patch
RUSTFLAGS="-C link-arg=--allow-undefined" cargo build --release --lib --target wasm32-unknown-unknown
node tools/build-labo.mjs --cc2 …/target/wasm32-unknown-unknown/release/cold_clear_2.wasm
```

Premiers résultats (décembre 2026, bot Tetrazz niveau Fort, environ 18 ms par pièce, un seul cœur pour chacun) :

| Adversaire | Temps par pièce | Tetrazz | Adversaire | Attaque par pièce (Tetrazz / adversaire) | Écart d'Elo estimé |
| --- | --- | --- | --- | --- | --- |
| Cold Clear 2 | 5 ms | 10 | 0 | 0,57 / 0,66 | Tetrazz devant, très nettement |
| Cold Clear 2 | 20 ms | 6 | 14 | 0,68 / 0,82 | −150 |
| Cold Clear | 20 ms | 6 | 14 | 0,67 / 0,77 | −150 |
| Cold Clear 2 | 100 ms | 4 | 6 | 0,72 / 0,85 | −70 (10 parties seulement) |

Après accélération de la recherche (cartes de collision, évaluation plus rapide : 2 fois plus de positions dans le même temps), le niveau Fort regarde 4 pièces à l'avance au lieu de 3 en 15 ms :

| Notre bot | Temps par pièce | Contre Cold Clear 2 à 20 ms | Attaque par pièce (Tetrazz / Cold Clear 2) | Écart d'Elo estimé |
| --- | --- | --- | --- | --- |
| Fort d'avant (3 pièces, 16 pistes) | 15 ms | 13 – 27 (40 parties) | 0,67 / 0,80 | −130 |
| Fort (4 pièces, 24 pistes) | 15 ms | 52 – 28 (80 parties) | 0,78 / 0,81 | +110 |
| Maximum (5 pièces, 24 pistes) | 20 ms | 27 – 13 (40 parties) | 0,84 / 0,84 | +130 |

À prendre avec prudence : ces duels se jouent dans notre arène, à notre avantage. Cold Clear 2 ne sait pas quels déchets il va recevoir (le TBP ne le dit pas), il repart de zéro à chaque montée de déchets, il ne réfléchit que sur un cœur, et il est réglé pour d'autres règles d'attaque et sans notre fin de partie. Notre bot, lui, connaît les déchets en attente.

Un réglage des poids en auto-affrontement (`tools/reglage.mjs`, 5 200 parties) a gagné 78 Elo contre l'ancien bot, mais rien contre Cold Clear 2 : il n'est pas adopté (`tools/reglages/`). Une recherche en arbre à la manière de Cold Clear est dans `bot.js`, mais elle est encore plus faible que le faisceau à temps égal.

## Lancer en local

```
npm install
npm run dev
```

Le site s'ouvre sur http://localhost:8787, avec le Worker. Ouvrir `index.html` directement ne marche pas, parce que les pages ont de vraies adresses. Sans réglages Supabase, le jeu marche sans comptes : records et réglages restent sur l'appareil.

Pour tester les comptes en local, lance `SUPABASE_URL=… SUPABASE_PUBLISHABLE_KEY=… npx wrangler dev` : le script de build tourne avant le serveur, et le Worker sert ces réglages dans `/config.js`. Rien n'est écrit dans le dépôt.

## Tests

```
npm install
npx playwright install chromium   # la première fois
npm test
```

Les tests (dossier `tests/`) jouent le site dans un vrai navigateur :

- `site.spec.js` : navigation, parties, réglages et touches, Zen, et tout le parcours d'un compte avec un faux Supabase (code, pseudo, parties, classement, profil, suppression), la langue des e-mails, l'affichage sur téléphone ;
- `music.spec.js` : la série d'accords et les grosses attaques ;
- `worker.spec.js` : le Worker lancé par `wrangler dev`, avec ses titres, statuts, redirections, plan du site et en-têtes de sécurité ;
- `unit/` : les règles du moteur (sac, rotations, T-spins, attaque, déchets, fin de partie) et le bot (positions atteignables, T-spin double), sans navigateur (`npm run test:unit`).

Sur GitHub, ils tournent à chaque envoi sur `main` (`.github/workflows/deploy.yml`), et le déploiement n'est lancé que s'ils passent. Une exécution prend 2 à 3 minutes de GitHub Actions ; un dépôt privé en a 2 000 gratuites par mois. Les envois qui ne touchent que des fichiers `.md` ne lancent rien.

## Mettre en ligne avec Cloudflare

Cloudflare sert `public/` comme site statique. Les requêtes vers ces fichiers sont gratuites et illimitées, et le dépôt GitHub peut rester privé.

1. Dans le tableau de bord Cloudflare, ouvre **Workers & Pages**, clique sur **Create application**, puis choisis **GitHub**. Autorise l'application Cloudflare sur ce dépôt.
2. Règle le projet :
   - **Nom** : `tetrazz`, le même que dans `wrangler.jsonc`, sinon le build échoue ;
   - **Build command** : peut rester vide. `wrangler.jsonc` lance lui-même `node scripts/build.mjs` avant chaque déploiement ;
   - **Deploy command** : `npx wrangler deploy`, la valeur par défaut.
3. Clique sur **Save and Deploy**. Le site est servi sur `tetrazz.<ton-sous-domaine>.workers.dev`. Ensuite, chaque push sur `main` le redéploie. Certains push ne déclenchent pas Workers Builds tout seuls (ceux faits par Claude, par exemple) : la GitHub Action `.github/workflows/deploy.yml` lance alors les tests puis, s'ils passent, relance le build en appelant un deploy hook. Pour l'activer :
   - dans Cloudflare, **Workers & Pages → tetrazz → Settings → Builds → Deploy Hooks → Add**, branche `main`, et copie l'adresse du hook ;
   - dans GitHub, **Settings → Secrets and variables → Actions → New repository secret**, nom `CLOUDFLARE_DEPLOY_HOOK`, valeur : l'adresse du hook.

   L'adresse du hook permet à n'importe qui de lancer un build : garde-la dans les secrets GitHub, jamais dans le code.
4. Le domaine `tetrazz.com` est branché dans le tableau de bord, dans **Workers & Pages → tetrazz → Settings → Domains & Routes**, avec `www.tetrazz.com`. Il n'est pas dans `wrangler.jsonc` : si on y ajoute un jour des `routes`, il faut y mettre ces deux domaines, sinon le déploiement les retire.

## Comptes et classement avec Supabase

### 1. La base

Crée un projet sur [supabase.com](https://supabase.com). Dans **SQL Editor**, colle `supabase/schema.sql` et clique sur **Run**. Le script peut être relancé sans risque.

Les règles d'accès sont les suivantes :
- tout le monde peut lire les profils, les parties et le classement ;
- un joueur connecté peut seulement créer et renommer son propre profil, et ajouter ses propres parties ;
- personne ne peut modifier ni effacer une partie, sauf en supprimant son compte, ce qui efface tout ;
- la base refuse les valeurs impossibles : plus de 15 pièces par seconde, 40 lignes en moins de 10 secondes, un Blitz de plus de deux minutes, un score hors de portée, plus d'une partie toutes les 5 secondes.

### 2. La connexion par code e-mail

Les joueurs se connectent sans mot de passe : ils reçoivent un code à 6 chiffres. Le lien contenu dans le même e-mail marche aussi.

1. Dans **Authentication → Emails**, remplace les modèles **Magic link** et **Confirm signup** par le contenu de `supabase/email-code.html`. C'est ce qui fait apparaître le code dans l'e-mail. Mets comme objet de ces deux modèles, sur une seule ligne :

   ```
   {{ if and .Data.lang (eq .Data.lang "fr") }}Ton code Tetrazz : {{ .Token }}{{ else }}Your Tetrazz code: {{ .Token }}{{ end }}
   ```

   L'e-mail part en français si la langue du compte est le français, en anglais sinon. Le site envoie la langue du navigateur à la création du compte, puis la met à jour à chaque connexion.
2. Dans **Authentication → URL Configuration** :
   - mets `https://tetrazz.com` dans **Site URL** ;
   - ajoute aux **Redirect URLs** `https://tetrazz.com/profil`, `https://www.tetrazz.com/profil` et `https://tetrazz.<ton-sous-domaine>.workers.dev/profil`.
3. **Envoi des e-mails** : le service d'e-mail intégré de Supabase n'envoie qu'aux membres de ton équipe Supabase, et 2 e-mails par heure au plus. Pour ouvrir les comptes au public, Tetrazz passe par Brevo (gratuit jusqu'à 300 e-mails par jour) :
   - dans Brevo, **Senders, Domains & Dedicated IPs** : authentifie ton domaine (enregistrements SPF et DKIM à ajouter dans le DNS), puis crée l'expéditeur `no-reply@<ton-domaine>` ;
   - dans Brevo, **Settings → SMTP & API**, onglet **SMTP** : relève le login SMTP et génère une clé SMTP (pas une clé API) ;
   - dans Supabase, **Authentication → Emails → SMTP Settings**, active **Enable custom SMTP** : expéditeur `no-reply@<ton-domaine>` (exactement l'adresse créée dans Brevo), nom `Tetrazz`, hôte `smtp-relay.brevo.com`, port `587`, identifiant = le login SMTP de Brevo, mot de passe = la clé SMTP, intervalle minimal 60 secondes ;
   - dans Supabase, **Authentication → Rate Limits** : passe la limite d'e-mails par heure de 30 à 100, par exemple.

   Les modèles d'e-mail du point 1 ne sont modifiables qu'une fois le SMTP branché. Si un e-mail n'arrive pas, regarde dans Brevo, **Transactional → Email logs**. Sans domaine à toi, une adresse Gmail comme expéditeur marche pour tester, mais les e-mails arrivent souvent en spam.

### 3. Les variables de build

Dans Cloudflare, ouvre le Worker `tetrazz`, puis **Settings → Build → Variables and secrets**. Ajoute :
- `SUPABASE_URL` : l'URL du projet, `https://xxxx.supabase.co` ;
- `SUPABASE_PUBLISHABLE_KEY` : la clé publishable, `sb_publishable_…`. Le build refuse les clés secrètes ;
- `SUPABASE_PROVIDERS`, en option : des boutons de connexion en plus, parmi `discord`, `google` et `github`, séparés par des virgules. Chaque fournisseur doit aussi être activé dans Supabase, dans **Authentication → Sign In / Providers**.

Relance un déploiement. Quand le bouton **Connexion** apparaît dans la barre de navigation, les comptes sont actifs.

### Avant d'ouvrir au public

Les comptes stockent une adresse e-mail. Une page qui explique ce qui est conservé et comment supprimer son compte est donc nécessaire, au titre du RGPD. La suppression du compte existe déjà dans le profil.

### Limites connues

- **Triche** : le jeu tourne dans le navigateur, donc un faux score crédible reste possible. Il se supprime à la main dans **Table Editor**, table `games`.
- **Mise en pause** : un projet Supabase gratuit se met en pause après environ une semaine sans activité. **Resume project** le relance avec ses données.
