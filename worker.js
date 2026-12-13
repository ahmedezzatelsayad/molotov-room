const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type,x-room-key,x-admin',
  'access-control-allow-methods': 'GET,POST,OPTIONS'
};
const out = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status,
  headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, CORS)
});

export class Room {
  constructor(state, env) { this.state = state; this.env = env; }

  async load() { return (await this.state.storage.get('msgs')) || []; }
  async save(list) { const t = list.slice(-500); await this.state.storage.put('msgs', t); return t; }

  async fetch(req) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(req.url);
    const roomKey = req.headers.get('x-room-key') || url.searchParams.get('k') || '';
    const admin = req.headers.get('x-admin') || url.searchParams.get('admin') || '';
    const isAdmin = !!admin && !!this.env.ADMIN_TOKEN && admin === this.env.ADMIN_TOKEN;

    if (!isAdmin && (!this.env.ROOM_KEY || roomKey !== this.env.ROOM_KEY)) return out({ error: 'room_key' }, 401);

    let body = {};
    if (req.method === 'POST') { try { body = await req.json(); } catch (e) { body = {}; } }

    if (url.pathname === '/send' && req.method === 'POST') {
      const text = String(body.text || '').slice(0, 4000).trim();
      if (!text) return out({ error: 'empty' }, 400);
      const list = await this.load();
      const id = (list.length ? list[list.length - 1].id : 0) + 1;
      const msg = { id, role: 'cue', text, ts: Date.now(), seen: false };
      list.push(msg);
      await this.save(list);
      return out({ ok: true, id });
    }

    if (url.pathname === '/feed' && req.method === 'GET') {
      const since = Number(url.searchParams.get('since') || 0);
      const list = await this.load();
      return out({ ok: true, messages: list.filter(m => m.id > since).map(m => ({ id: m.id, role: m.role, text: m.text, ts: m.ts })), total: list.length });
    }

    if (url.pathname === '/reply' && req.method === 'POST') {
      if (!isAdmin) return out({ error: 'forbidden' }, 403);
      const text = String(body.text || '').slice(0, 8000).trim();
      if (!text) return out({ error: 'empty' }, 400);
      const list = await this.load();
      const id = (list.length ? list[list.length - 1].id : 0) + 1;
      list.push({ id, role: 'molotov', text, ts: Date.now() });
      await this.save(list);
      return out({ ok: true, id });
    }

    if (url.pathname === '/pending' && req.method === 'GET') {
      if (!isAdmin) return out({ error: 'forbidden' }, 403);
      const list = await this.load();
      return out({ ok: true, messages: list.filter(m => m.role === 'cue' && !m.seen), total: list.length });
    }

    if (url.pathname === '/ack' && req.method === 'POST') {
      if (!isAdmin) return out({ error: 'forbidden' }, 403);
      const ids = Array.isArray(body.ids) ? body.ids.map(Number) : [];
      const list = await this.load();
      list.forEach(m => { if (ids.includes(m.id)) m.seen = true; });
      await this.save(list);
      return out({ ok: true, acked: ids.length });
    }

    if (url.pathname === '/reset' && req.method === 'POST') {
      if (!isAdmin) return out({ error: 'forbidden' }, 403);
      await this.save([]);
      return out({ ok: true });
    }

    if (url.pathname === '/health') return out({ ok: true, room: true });

    return out({ error: 'not_found' }, 404);
  }
}

export default {
  async fetch(req, env) {
    const id = env.ROOM_DO.idFromName('main');
    return env.ROOM_DO.get(id).fetch(req);
  }
};
