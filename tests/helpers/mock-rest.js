// Faux Supabase REST pour les tests du Worker : deux joueurs, Lina (Maître) et Kenji (sans record).
// Le Worker est lancé avec SUPABASE_URL=http://127.0.0.1:8791 et SUPABASE_PUBLISHABLE_KEY=sb_publishable_test.
import { createServer } from 'node:http';

const PORT = +process.argv[2] || 8791;
const PROFILES = [{ id: 'u1', username: 'Lina' }, { id: 'u2', username: 'Kenji' }];
const STATS = { u1: { best_sprint: 39120, best_blitz: 41000, games: 52 }, u2: { best_sprint: null, best_blitz: null, games: 1 } };

createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), q = u.searchParams, eq = (k) => (q.get(k) || '').replace(/^eq\./, '');
  if (req.headers.apikey !== 'sb_publishable_test') { res.writeHead(401); return res.end('{}'); }
  let rows = [];
  if (u.pathname === '/rest/v1/profiles') rows = PROFILES.filter((p) => p.username === eq('username'));
  else if (u.pathname === '/rest/v1/player_stats') rows = STATS[eq('user_id')] ? [STATS[eq('user_id')]] : [];
  else if (u.pathname === '/rest/v1/leaderboard_sprint') rows = [{ username: 'Lina' }];
  else if (u.pathname === '/rest/v1/leaderboard_blitz') rows = [{ username: 'Lina' }, { username: 'Kenji' }];
  res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' });
  res.end(JSON.stringify(rows));
}).listen(PORT, '127.0.0.1', () => console.log(`faux Supabase REST sur http://127.0.0.1:${PORT}`));
