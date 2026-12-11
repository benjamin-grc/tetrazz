// Worker Tetrazz : il sert les pages du site (les fichiers JS, CSS, polices et images partent
// directement des fichiers statiques, voir run_worker_first dans wrangler.jsonc).
// Pour chaque page, il :
// - redirige www.tetrazz.com et l'adresse en workers.dev vers tetrazz.com ;
// - renvoie la page du site avec son titre, sa description, son adresse de référence et son aperçu
//   de partage (Open Graph), et affiche directement la bonne vue, sans attendre le JavaScript ;
// - remplit les pages joueur à partir de Supabase (titre, records) ;
// - répond 404 aux adresses qui n'existent pas ;
// - ajoute une empreinte (?v=…) aux fichiers appelés par la page, pour qu'ils restent en cache ;
// - ajoute les en-têtes de sécurité.
// Il sert aussi /config.js (les réglages Supabase lus par le site) et génère /sitemap.xml.
import { CONFIG_JS, SCRIPT_HASHES, SUPABASE, VERSIONS } from './generated/build.js';

const SITE = 'Tetrazz';
const DEFAULT_ORIGIN = 'https://tetrazz.com';

// titres du record 40 lignes : à garder identiques à TITLES dans public/js/site.js
const TITLES = [[Infinity, 'Initié'], [180000, 'Apprenti'], [120000, 'Adepte'], [80000, 'Expert'], [60000, 'Vétéran'], [40000, 'Maître'], [30000, 'Grand Maître']];
const titleOf = (best) => { let n = 0; if (best > 0) for (let i = 1; i < TITLES.length; i++) if (best < TITLES[i][0]) n = i; return TITLES[n][1]; };
const fmtT = (ms) => { const s = (+ms || 0) / 1000, m = Math.floor(s / 60); return m + ':' + (s - m * 60).toFixed(2).padStart(5, '0').replace('.', ','); };
const fmtN = (n) => Math.round(+n || 0).toLocaleString('fr-FR');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// pages fixes : vue affichée, titre, description ; noindex pour les pages privées
const PAGES = {
  '/': { view: 'home', title: 'Tetrazz : le jeu de blocs où chaque ligne joue du jazz', desc: 'Le jeu de blocs où chaque ligne effacée joue un accord de jazz. 40 lignes, Blitz et Zen, avec comptes joueurs, titres et classement en ligne.' },
  '/classement': { view: 'lb', title: 'Classement 40 lignes · Tetrazz', desc: 'Les meilleurs temps aux 40 lignes sur Tetrazz : records, pièces par seconde et titres des joueurs, d’Initié à Grand Maître.' },
  '/40-lignes': { view: 'play', title: '40 lignes : efface 40 lignes le plus vite possible · Tetrazz', desc: 'Le sprint de Tetrazz : efface 40 lignes le plus vite possible, avec rotation SRS, réserve et cinq pièces à l’avance. Ton record te donne ton titre.' },
  '/blitz': { view: 'play', title: 'Blitz : deux minutes pour marquer le plus de points · Tetrazz', desc: 'Le Blitz de Tetrazz : deux minutes pour marquer le plus de points, avec une vitesse qui monte toutes les 8 lignes. T-spins, combos et quadruples rapportent gros.' },
  '/zen': { view: 'play', title: 'Zen : jouer sans chrono ni fin · Tetrazz', desc: 'Le mode Zen de Tetrazz : ni chrono ni fin. Si la pile déborde, elle s’efface, et la partie reprend là où tu l’as laissée.' },
  '/profil': { view: 'profile', title: 'Profil · Tetrazz', desc: 'Ton profil Tetrazz : records, titre, dernières parties et réglages.', noindex: true },
};
const BLITZ_LB = { view: 'lb', title: 'Classement Blitz · Tetrazz', desc: 'Les meilleurs scores en Blitz sur Tetrazz : deux minutes pour marquer le plus de points.' };
const NOT_FOUND = { view: '404', title: 'Page introuvable · Tetrazz', desc: 'Cette page n’existe pas sur Tetrazz.', noindex: true };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = (env.CANONICAL_ORIGIN || DEFAULT_ORIGIN).replace(/\/+$/, '');
    const host = new URL(origin).hostname;

    // adresses secondaires : tout renvoie vers le domaine principal
    if (url.hostname === 'www.' + host || /^tetrazz\.[^.]+\.workers\.dev$/.test(url.hostname)) {
      return Response.redirect(origin + url.pathname + url.search, 301);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') return env.ASSETS.fetch(request);

    const path = url.pathname;
    if (path === '/index.html') return Response.redirect(new URL('/' + url.search, url).href, 301);
    if (path.length > 1 && path.endsWith('/')) return Response.redirect(new URL(path.replace(/\/+$/, '') + url.search, url).href, 301);
    if (path === '/sitemap.xml') return sitemap(origin);
    if (path === '/config.js') {
      // appelé avec son empreinte (?v=…) par les pages : gardé un an en cache
      return new Response(CONFIG_JS, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
    }

    let meta = PAGES[path];
    if (meta) {
      if (path === '/classement' && url.searchParams.get('mode') === 'blitz') meta = { ...BLITZ_LB, canonical: '/classement?mode=blitz' };
      else meta = { ...meta, canonical: path };
      return page(env, url, origin, meta, 200);
    }
    const m = /^\/joueur\/([A-Za-z0-9_-]{1,32})$/.exec(path);
    if (m) {
      const player = await playerMeta(m[1]);
      return page(env, url, origin, player.meta, player.status);
    }
    // un fichier qui n'est pas dans les dossiers servis directement (favicon.ico…) : on le cherche
    if (/\.[a-z0-9]+$/i.test(path)) {
      const res = await env.ASSETS.fetch(request);
      if (res.status !== 404) return res;
    }
    return page(env, url, origin, NOT_FOUND, 404);
  },
};

// requête en lecture seule sur les vues publiques de Supabase, abandonnée au bout de 1,5 s
async function rest(query) {
  if (!SUPABASE.url) throw new Error('Supabase non configuré');
  const res = await fetch(`${SUPABASE.url}/rest/v1/${query}`, {
    headers: { apikey: SUPABASE.key, accept: 'application/json' },
    signal: AbortSignal.timeout(1500),
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  return res.json();
}

async function playerMeta(name) {
  const canonical = '/joueur/' + encodeURIComponent(name);
  const generic = { view: 'player', title: `${name} · ${SITE}`, desc: `Le profil de ${name} sur Tetrazz : titre, records et dernières parties.`, canonical, type: 'profile' };
  try {
    const [p] = await rest(`profiles?select=id,username&username=eq.${encodeURIComponent(name)}`);
    if (!p) return { status: 404, meta: { ...NOT_FOUND, view: 'player', title: `Joueur introuvable · ${SITE}` } };
    const [s = {}] = await rest(`player_stats?select=best_sprint,best_blitz,games&user_id=eq.${p.id}`);
    const t = titleOf(s.best_sprint);
    const parts = [t];
    if (s.best_sprint) parts.push(`record 40 lignes ${fmtT(s.best_sprint)}`);
    if (s.best_blitz) parts.push(`record Blitz ${fmtN(s.best_blitz)} points`);
    if (s.games) parts.push(`${fmtN(s.games)} partie${s.games > 1 ? 's' : ''}`);
    return { status: 200, meta: { ...generic, title: `${p.username} · ${t} · ${SITE}`, desc: `${p.username} sur Tetrazz : ${parts.join(', ')}.`, canonical: '/joueur/' + encodeURIComponent(p.username) } };
  } catch {
    // Supabase injoignable ou non configuré : page joueur générique, le JavaScript la remplira
    return { status: 200, meta: generic };
  }
}

// adresse d'un fichier du site avec son empreinte
const versioned = (p) => (VERSIONS[p] ? `${p}?v=${VERSIONS[p]}` : p);

async function page(env, url, origin, meta, status) {
  const res = await env.ASSETS.fetch(new URL('/', url));
  const canonical = meta.canonical ? origin + meta.canonical : null;
  const image = origin + versioned('/og.png');
  const tags = [
    canonical && `<link rel="canonical" href="${esc(canonical)}">`,
    meta.noindex && '<meta name="robots" content="noindex">',
    `<meta property="og:site_name" content="${SITE}">`,
    `<meta property="og:type" content="${meta.type || 'website'}">`,
    '<meta property="og:locale" content="fr_FR">',
    `<meta property="og:title" content="${esc(meta.title)}">`,
    `<meta property="og:description" content="${esc(meta.desc)}">`,
    canonical && `<meta property="og:url" content="${esc(canonical)}">`,
    `<meta property="og:image" content="${esc(image)}">`,
    '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="Tetrazz, le jeu de blocs où chaque ligne effacée joue un accord de jazz">',
    '<meta name="twitter:card" content="summary_large_image">',
    meta.view === 'home' && `<script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'WebSite', name: SITE, url: origin + '/', inLanguage: 'fr' },
        { '@type': 'VideoGame', name: SITE, url: origin + '/', inLanguage: 'fr', description: meta.desc,
          genre: ['Puzzle', 'Jeu de blocs'], gamePlatform: 'Navigateur web', applicationCategory: 'Game',
          playMode: 'SinglePlayer', isAccessibleForFree: true, image },
      ],
    }).replace(/</g, '\\u003c')}</script>`,
  ].filter(Boolean).join('');

  const rewriter = new HTMLRewriter()
    .on('title', { element(e) { e.setInnerContent(meta.title); } })
    .on('meta[name="description"]', { element(e) { e.setAttribute('content', meta.desc); } })
    .on('head', { element(e) { e.append(tags, { html: true }); } })
    .on('script[src^="/"]', { element(e) { e.setAttribute('src', versioned(e.getAttribute('src').split('?')[0])); } })
    .on('link[href^="/"]', { element(e) { e.setAttribute('href', versioned(e.getAttribute('href').split('?')[0])); } })
    // la bonne vue est visible dès l'arrivée de la page, sans attendre le JavaScript
    .on(`#v-${meta.view}`, { element(e) { e.removeAttribute('hidden'); } });
  if (SUPABASE.url) {
    // comptes actifs : on garde la place des blocs remplis ensuite, pour que la page ne saute pas
    const unhide = { element(e) { e.removeAttribute('hidden'); } };
    rewriter.on('#homeLb', unhide).on('#recentStrip', unhide);
  }

  return new Response(rewriter.transform(res).body, { status, headers: htmlHeaders(meta) });
}

function htmlHeaders(meta) {
  const sb = SUPABASE.url ? new URL(SUPABASE.url).origin : '';
  const csp = [
    "default-src 'self'",
    `script-src 'self' ${SCRIPT_HASHES.join(' ')}`.trim(),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self'${sb ? ` ${sb} ${sb.replace(/^http/, 'ws')}` : ''}`,
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  const h = new Headers({
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'public, max-age=0, must-revalidate',
    'content-security-policy': csp,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'x-frame-options': 'DENY',
  });
  if (meta.noindex) h.set('x-robots-tag', 'noindex');
  return h;
}

// plan du site : les pages fixes et les pages des joueurs classés
async function sitemap(origin) {
  const urls = ['/', '/classement', '/classement?mode=blitz', '/40-lignes', '/blitz', '/zen'];
  try {
    const [a, b] = await Promise.all([
      rest('leaderboard_sprint?select=username&order=time_ms.asc&limit=2000'),
      rest('leaderboard_blitz?select=username&order=score.desc&limit=2000'),
    ]);
    for (const n of new Set([...a, ...b].map((r) => r.username))) urls.push('/joueur/' + encodeURIComponent(n));
  } catch { /* sans Supabase, seulement les pages fixes */ }
  const body = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => `  <url><loc>${esc(origin + u)}</loc></url>`).join('\n') + '\n</urlset>\n';
  return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
