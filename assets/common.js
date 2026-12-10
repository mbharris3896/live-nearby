// Live Nearby — shared helpers and data layer.
// Uses Supabase when assets/config.js has keys; otherwise runs a demo with sample data.
(function () {
  const cfg = window.LN_CONFIG || {};
  const live = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const sb = live ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;

  // ---------- small helpers ----------
  const pad = n => String(n).padStart(2, '0');
  const H = {
    esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    ymd: d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()),
    parseDay: s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); },
    mins: t => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + m; },
    hhmm: t => String(t || '').slice(0, 5),
    fmt: t => { let [h, m] = String(t).split(':').map(Number); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + (m ? ':' + pad(m) : '') + ' ' + ap; },
    DAYS: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    GENRES: ['Irish', 'Jazz', 'Rock & covers', 'Blues', 'Country', 'Acoustic', 'Other'],
    slug: c => String(c.short || c.id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    $: id => document.getElementById(id),
    // walking distance (metres) between two points
    meters: (a, b) => {
      const R = 6371000, toR = x => x * Math.PI / 180;
      const dLat = toR(b.lat - a.lat), dLng = toR(b.lng - a.lng);
      const s = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
      return 2 * R * Math.asin(Math.sqrt(s));
    },
    away: m => m < 2500 ? Math.max(1, Math.round(m * 1.25 / 80)) + ' min walk' : (m / 1609).toFixed(m < 16000 ? 1 : 0) + ' mi away'
  };

  // ---------- demo data (used only when no keys are set) ----------
  const DEMO = (() => {
    const cities = [
      { id: 'oldtown', name: 'Old Town Alexandria, VA', short: 'Old Town', lat: 38.8050, lng: -77.0470, zoom: 16, sort: 1 },
      { id: 'capemay', name: 'Cape May, NJ', short: 'Cape May', lat: 38.9330, lng: -74.9185, zoom: 16, note: 'Many spots are busiest in summer.', sort: 2 }
    ];
    const v = (id, city_id, name, address, lat, lng) => ({ id, city_id, name, address, lat, lng, approved: true });
    const venues = [
      v('v1', 'oldtown', 'Blackwall Hitch', '5 Cameron St', 38.8058, -77.0394),
      v('v2', 'oldtown', "Daniel O'Connell's", '112 King St', 38.8044, -77.0408),
      v('v3', 'oldtown', '219 Restaurant · Basin Street Lounge', '219 King St', 38.8046, -77.0425),
      v('v4', 'oldtown', "Murphy's Grand Irish Pub", '713 King St', 38.8053, -77.0478),
      v('v5', 'oldtown', 'The Light Horse', '715 King St', 38.8051, -77.0480),
      v('v6', 'oldtown', "Augie's Mussel House", '1106 King St', 38.8061, -77.0527),
      v('v7', 'oldtown', "Laporta's", '1600 Duke St', 38.8044, -77.0596),
      v('v8', 'capemay', 'The Rusty Nail', '205 Beach Ave', 38.9316, -74.9254),
      v('v9', 'capemay', "Carney's", '401 Beach Ave', 38.9322, -74.9218),
      v('v10', 'capemay', 'Cabanas Beach Bar & Grill', '429 Beach Ave', 38.9324, -74.9210),
      v('v11', 'capemay', 'The Ugly Mug', '426 Washington St Mall', 38.9343, -74.9220),
      v('v12', 'capemay', 'King Edward Bar at the Chalfonte', '301 Howard St', 38.9345, -74.9178),
      v('v13', 'capemay', "Harry's Ocean Bar & Grille", '1025 Beach Ave', 38.9348, -74.9110)
    ];
    const t = new Date(), d = k => { const x = new Date(t); x.setDate(x.getDate() + k); return H.ymd(x); };
    const s = (id, venue_id, band, k, start_time, end_time, genre, cover, weekly) =>
      ({ id, venue_id, band, show_date: d(k), start_time, end_time, genre, cover, weekly: !!weekly, posted_as: 'band', posted_by: 'demo-other' });
    const shows = [
      s('s1', 'v4', 'The Shannon Strays', 0, '19:00', '23:30', 'Irish', 'Free', true),
      s('s2', 'v2', 'King Street Revival', 0, '21:00', '00:30', 'Rock & covers', '$5'),
      s('s3', 'v3', 'Marisol Quartet', 0, '20:30', '23:30', 'Jazz', '$10'),
      s('s4', 'v1', 'Harbor Lights', 1, '19:00', '22:00', 'Country', 'Free'),
      s('s5', 'v7', 'Duke Street Trio', 0, '18:30', '21:30', 'Jazz', 'Free', true),
      s('s6', 'v6', 'Molly Pike', 2, '17:30', '20:30', 'Acoustic', 'Free'),
      s('s7', 'v5', 'Low Tide Blues Band', 3, '21:00', '00:00', 'Blues', '$5'),
      s('c1', 'v8', 'Sand Dollar Sound', 0, '18:00', '21:00', 'Rock & covers', 'Free', true),
      s('c2', 'v9', 'The Lighthouse Keepers', 0, '21:30', '01:00', 'Rock & covers', '$5'),
      s('c3', 'v11', 'Tess Marlow', 0, '19:00', '22:00', 'Acoustic', 'Free'),
      s('c4', 'v12', 'Cape Island Jazz Duo', 1, '19:30', '22:30', 'Jazz', 'Free'),
      s('c5', 'v10', 'Dune Road', 2, '20:00', '23:30', 'Country', '$5'),
      s('c6', 'v13', 'Salt Air Blues', 3, '17:00', '20:00', 'Blues', 'Free')
    ];
    return { cities, venues, shows, user: null, n: 100 };
  })();

  // ---------- data API ----------
  const authListeners = [];
  let user = null, admin = false;

  async function refreshUser() {
    if (!live) { user = DEMO.user; admin = !!user; return; }
    const { data } = await sb.auth.getSession();
    user = data.session ? data.session.user : null;
    admin = false;
    if (user) {
      const { data: p } = await sb.from('profiles').select('is_admin').eq('id', user.id).maybeSingle();
      admin = !!(p && p.is_admin);
    }
  }
  const fire = () => authListeners.forEach(f => { try { f(user, admin); } catch (e) { console.error(e); } });
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

  const LN = {
    H, live,
    ready: (async () => {
      await refreshUser();
      if (live) sb.auth.onAuthStateChange(async () => { await refreshUser(); fire(); });
    })(),
    user: () => user,
    isAdmin: () => admin,
    onAuth: f => authListeners.push(f),

    async signIn(email) {
      if (!live) { DEMO.user = { id: 'demo-me', email }; await refreshUser(); fire(); return 'demo'; }
      const redirect = location.origin + location.pathname;
      ok(await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } }));
      return 'sent';
    },
    async signOut() {
      if (!live) { DEMO.user = null; await refreshUser(); fire(); return; }
      await sb.auth.signOut();
    },

    async cities() {
      if (!live) return DEMO.cities.slice();
      return ok(await sb.from('cities').select('*').order('sort'));
    },
    // approved venues for a city (admins also get pending ones when all=true)
    async venues(cityId, all) {
      if (!live) return DEMO.venues.filter(v => (!cityId || v.city_id === cityId) && (all || v.approved));
      let q = sb.from('venues').select('*').order('name');
      if (cityId) q = q.eq('city_id', cityId);
      if (!all) q = q.eq('approved', true);
      return ok(await q);
    },
    // shows at the given venues that are recent, upcoming, or repeat weekly
    async shows(venueIds) {
      if (!venueIds.length) return [];
      const y = new Date(); y.setDate(y.getDate() - 1);
      const from = H.ymd(y);
      if (!live) return DEMO.shows.filter(s => venueIds.includes(s.venue_id) && (s.weekly || s.show_date >= from));
      return ok(await sb.from('shows').select('*').in('venue_id', venueIds).or(`weekly.eq.true,show_date.gte.${from}`).limit(1000));
    },
    async addShow(s) {
      if (!user) throw new Error('Please sign in first.');
      if (!live) { const row = { ...s, id: 'n' + (DEMO.n++), posted_by: user.id }; DEMO.shows.push(row); return row; }
      return ok(await sb.from('shows').insert({ ...s, posted_by: user.id }).select().single());
    },
    async deleteShow(id) {
      if (!live) { DEMO.shows = DEMO.shows.filter(s => s.id !== id); return; }
      ok(await sb.from('shows').delete().eq('id', id));
    },
    async suggestVenue(v) {
      if (!user) throw new Error('Please sign in first.');
      if (!live) { DEMO.venues.push({ ...v, id: 'v' + (DEMO.n++), approved: admin, created_by: user.id }); return; }
      ok(await sb.from('venues').insert({ ...v, created_by: user.id }));
    },
    // admin only
    async updateVenue(id, patch) {
      if (!live) { Object.assign(DEMO.venues.find(v => v.id === id) || {}, patch); return; }
      ok(await sb.from('venues').update(patch).eq('id', id));
    },
    async deleteVenue(id) {
      if (!live) { DEMO.venues = DEMO.venues.filter(v => v.id !== id); DEMO.shows = DEMO.shows.filter(s => s.venue_id !== id); return; }
      ok(await sb.from('venues').delete().eq('id', id));
    },

    // Expand weekly shows into dated occurrences within [today-1, today+days).
    occurrences(rows, days) {
      const now = new Date(), today = H.parseDay(H.ymd(now)), nowM = now.getHours() * 60 + now.getMinutes(), out = [];
      for (const s of rows) {
        if (!s || !s.show_date) continue;
        const base = H.parseDay(s.show_date);
        for (let k = -1; k < days; k++) {
          const day = new Date(today); day.setDate(day.getDate() + k);
          const hit = s.weekly ? (day >= base && day.getDay() === base.getDay()) : H.ymd(day) === s.show_date;
          if (!hit) continue;
          const st = H.mins(s.start_time); let en = H.mins(s.end_time); if (en <= st) en += 1440;
          const off = k * 1440, isLive = nowM >= st + off && nowM < en + off;
          if (k === -1 && !isLive) continue;
          const ended = !isLive && nowM >= en + off;
          if (ended) continue;
          out.push({ ...s, day, live: isLive, dayKey: k, sortKey: off + st });
        }
      }
      return out.sort((a, b) => a.sortKey - b.sortKey);
    }
  };
  window.LN = LN;
})();
