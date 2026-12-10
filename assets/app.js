// Live Nearby — main page
(async function () {
  const { H } = LN, $ = H.$, esc = H.esc;
  let cities = [], city = null, venues = [], rows = [], when = 'tonight', genre = 'All', venueSel = null, by = 'band', me = null;
  let map = null, layer = null, meMarker = null, pendingPost = false;

  if (!LN.live) $('demoBanner').classList.remove('hidden');

  // ---------- sheets ----------
  const openSheet = id => { $(id).classList.add('open'); const f = $(id).querySelector('input,select'); if (f) setTimeout(() => f.focus(), 30); };
  const closeSheet = id => $(id).classList.remove('open');
  document.querySelectorAll('.sheet').forEach(s => {
    s.addEventListener('click', e => { if (e.target === s || e.target.closest('[data-close]')) closeSheet(s.id); });
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.sheet.open').forEach(s => closeSheet(s.id)); });

  // ---------- account area ----------
  function drawAcct() {
    const u = LN.user();
    $('acct').innerHTML = u
      ? `<span>${esc(u.email || 'Signed in')}</span>${LN.isAdmin() ? '<a class="link" href="admin.html">Admin</a>' : ''}<button class="link" id="signOut">Sign out</button>`
      : `<button class="link" id="signInBtn">Sign in</button>`;
    if (u) $('signOut').onclick = () => LN.signOut();
    else $('signInBtn').onclick = () => { pendingPost = false; showSignIn(); };
  }
  function showSignIn() {
    $('siErr').textContent = ''; $('siOk').classList.add('hidden'); $('siBtn').disabled = false;
    openSheet('signin');
  }
  $('siForm').onsubmit = async e => {
    e.preventDefault();
    const email = $('siEmail').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) { $('siErr').textContent = 'Enter a valid email address.'; return; }
    $('siBtn').disabled = true; $('siErr').textContent = '';
    try {
      const r = await LN.signIn(email);
      if (r === 'demo') { closeSheet('signin'); if (pendingPost) openPost(); }
      else $('siOk').classList.remove('hidden');
    } catch (err) { $('siErr').textContent = 'Could not send the link: ' + err.message; $('siBtn').disabled = false; }
  };
  LN.onAuth(() => { drawAcct(); render(); });

  // ---------- towns ----------
  function pickCityFromHash() {
    const h = location.hash.slice(1);
    return cities.find(c => H.slug(c) === h || c.id === h);
  }
  async function setCity(c, push) {
    city = c; venueSel = null;
    try { localStorage.setItem('ln-city', c.id); } catch (e) {}
    if (push) { try { history.replaceState(null, '', '#' + H.slug(c)); } catch (e) {} }
    $('cities').querySelectorAll('[data-city]').forEach(b => b.setAttribute('aria-pressed', b.dataset.city === c.id));
    $('h1').textContent = 'Live music in ' + c.short + ', right now';
    $('maphint').textContent = (c.note ? c.note + ' ' : '') + 'Amber pins have music on; glowing pins are live now. Pin positions are approximate.';
    map.setView([c.lat, c.lng], c.zoom || 16);
    await load(true);
  }

  async function load(fit) {
    try {
      venues = await LN.venues(city.id);
      rows = await LN.shows(venues.map(v => v.id));
      if (fit && venues.length) map.fitBounds(L.latLngBounds(venues.map(v => [v.lat, v.lng])), { padding: [50, 70], maxZoom: 17 });
    } catch (err) {
      $('status').textContent = 'Could not load shows right now. Check your connection and refresh.';
      venues = venues || []; rows = rows || [];
    }
    render();
  }

  // ---------- filtering + drawing ----------
  function filtered() {
    const days = when === 'week' ? 7 : 1;
    return LN.occurrences(rows, days).filter(o => {
      if (when === 'now' && !o.live) return false;
      if (when === 'tonight' && o.dayKey > 0) return false;
      if (genre !== 'All' && o.genre !== genre) return false;
      return true;
    });
  }

  function drawMap(occ) {
    if (!layer) return;
    layer.clearLayers();
    const byV = {};
    occ.forEach(o => (byV[o.venue_id] ??= []).push(o));
    venues.forEach(v => {
      const os = byV[v.id] || [], on = os.length > 0, isLive = os.some(o => o.live);
      const label = on ? (isLive ? 'Live now' : H.fmt(os[0].start_time)) : '';
      const cls = 'pin' + (on ? '' : ' off') + (isLive ? ' live' : '') + (venueSel === v.id ? ' sel' : '');
      const html = `<div class="${cls}">${on ? `<span class="lab">${esc(label)}</span><span class="stem"></span>` : ''}<span class="dot"></span></div>`;
      const m = L.marker([v.lat, v.lng], {
        icon: L.divIcon({ className: 'pinwrap', html, iconSize: [0, 0], iconAnchor: [0, 0] }),
        title: v.name + (on ? ' — ' + os.length + ' show' + (os.length > 1 ? 's' : '') : ''),
        keyboard: true, riseOnHover: true, zIndexOffset: isLive ? 1000 : on ? 500 : 0
      });
      m.on('click', () => { venueSel = venueSel === v.id ? null : v.id; render(); $('listTitle').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
      m.addTo(layer);
    });
  }

  function render() {
    if (!city) return;
    const occ = filtered();
    drawMap(occ);
    const shown = venueSel ? occ.filter(o => o.venue_id === venueSel) : occ;
    const vById = Object.fromEntries(venues.map(v => [v.id, v]));
    const sel = vById[venueSel];
    $('listTitle').textContent = (sel ? sel.name + ' · ' : '') + ({ now: 'Playing now', tonight: 'Tonight', week: 'Next 7 days' })[when];
    $('venueFilter').innerHTML = sel ? '<button class="link" id="clearV">Show all venues</button>' : '';
    if (sel) $('clearV').onclick = () => { venueSel = null; render(); };
    const u = LN.user();
    $('shows').innerHTML = shown.length ? shown.map(o => {
      const v = vById[o.venue_id] || { name: '', address: '' };
      const dayLbl = o.live ? 'LIVE NOW' : o.dayKey === 0 ? 'TODAY' : o.dayKey === 1 ? 'TOMORROW' : H.DAYS[o.day.getDay()].toUpperCase() + ' ' + o.day.getDate();
      const dist = me && v.lat ? H.away(H.meters(me, v)) : '';
      const dir = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(v.lat + ',' + v.lng)}`;
      const mine = u && (o.posted_by === u.id || LN.isAdmin());
      return `<article class="show${o.live ? ' live' : ''}"><div class="when"><small>${dayLbl}</small>${esc(H.fmt(o.start_time))}</div><div>
        <div class="band">${esc(o.band)}</div>
        <div class="meta">${esc(v.name)} · ${esc(v.address)}</div>
        <div class="meta">${esc(H.fmt(o.start_time))}–${esc(H.fmt(o.end_time))}${dist ? ' · ' + esc(dist) : ''}</div>
        <div class="tags">${o.live ? '<span class="tag livetag">● Live</span>' : ''}<span class="tag">${esc(o.genre)}</span><span class="tag">${esc(o.cover || 'Free')}</span>${o.weekly ? '<span class="tag">Every ' + H.DAYS[H.parseDay(o.show_date).getDay()] + '</span>' : ''}</div>
        <div class="cardlinks"><a href="${dir}" target="_blank" rel="noopener">Directions</a>${mine ? `<button data-rm="${esc(o.id)}">Remove</button>` : ''}</div>
      </div></article>`;
    }).join('') : `<div class="empty">${when === 'now' ? 'Nothing is playing this minute. Try “Tonight” or “Next 7 days”.' : 'No shows match yet. Playing somewhere? Post it.'}</div>`;
  }

  // ---------- controls ----------
  document.querySelectorAll('[data-when]').forEach(b => b.onclick = () => {
    when = b.dataset.when;
    document.querySelectorAll('[data-when]').forEach(x => x.setAttribute('aria-pressed', x === b));
    render();
  });
  $('genres').innerHTML = ['All', ...H.GENRES].map(g => `<button class="chip" data-g="${esc(g)}" aria-pressed="${g === 'All'}">${esc(g)}</button>`).join('');
  $('genres').onclick = e => {
    const b = e.target.closest('[data-g]'); if (!b) return;
    genre = b.dataset.g;
    $('genres').querySelectorAll('[data-g]').forEach(x => x.setAttribute('aria-pressed', x === b));
    render();
  };
  $('shows').onclick = async e => {
    const b = e.target.closest('[data-rm]'); if (!b) return;
    b.disabled = true; b.textContent = 'Removing…';
    try { await LN.deleteShow(b.dataset.rm); await load(); }
    catch (err) { b.disabled = false; b.textContent = 'Remove'; $('status').textContent = 'Could not remove that show: ' + err.message; }
  };
  $('nearMe').onclick = () => {
    if (!navigator.geolocation) { $('status').textContent = 'Your browser cannot share your location.'; return; }
    $('nearMe').textContent = 'Finding you…';
    navigator.geolocation.getCurrentPosition(p => {
      me = { lat: p.coords.latitude, lng: p.coords.longitude };
      $('nearMe').textContent = '◎ Near me';
      if (meMarker) meMarker.remove();
      meMarker = L.marker([me.lat, me.lng], { icon: L.divIcon({ className: 'pinwrap', html: '<div class="me"></div>', iconSize: [0, 0] }), interactive: false }).addTo(map);
      // jump to the closest town
      const near = cities.slice().sort((a, b) => H.meters(me, a) - H.meters(me, b))[0];
      if (near && near.id !== city.id && H.meters(me, near) < 20000) setCity(near, true);
      else if (H.meters(me, city) < 5000) map.setView([me.lat, me.lng], 16);
      render();
    }, () => { $('nearMe').textContent = '◎ Near me'; $('status').textContent = 'Location is off, so walking times are hidden. You can still browse the map.'; },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  };

  // ---------- posting ----------
  function fillVenues() {
    $('fVenue').innerHTML = '<option value="">Choose a venue in ' + esc(city.short) + '</option>' +
      venues.map(v => `<option value="${esc(v.id)}">${esc(v.name)} — ${esc(v.address)}</option>`).join('');
    if (venueSel) $('fVenue').value = venueSel;
  }
  function openPost() {
    if (!LN.user()) { pendingPost = true; showSignIn(); return; }
    fillVenues();
    $('postSub').textContent = 'Posting in ' + city.name + '. It shows on the map right away.';
    $('fDate').value = H.ymd(new Date()); $('err').textContent = ''; $('postBtn').disabled = false;
    openSheet('post');
  }
  $('openPost').onclick = openPost;
  $('fGenre').innerHTML = H.GENRES.map(g => `<option>${esc(g)}</option>`).join('');
  document.querySelectorAll('[data-by]').forEach(b => b.onclick = () => {
    by = b.dataset.by;
    document.querySelectorAll('[data-by]').forEach(x => x.setAttribute('aria-pressed', x === b));
  });
  $('form').onsubmit = async e => {
    e.preventDefault();
    const s = {
      venue_id: $('fVenue').value, band: $('fBand').value.trim(), show_date: $('fDate').value,
      start_time: $('fStart').value, end_time: $('fEnd').value, genre: $('fGenre').value,
      cover: $('fCover').value.trim() || 'Free', weekly: $('fWeekly').checked, posted_as: by
    };
    const err = m => { $('err').textContent = m; };
    if (!s.band) return err('Add the band or artist name.');
    if (!s.venue_id) return err('Pick a venue.');
    if (!s.show_date || !s.start_time || !s.end_time) return err('Add a date, start time and end time.');
    if (s.show_date < H.ymd(new Date()) && !s.weekly) return err('That date has already passed.');
    $('postBtn').disabled = true; err('');
    try {
      await LN.addShow(s);
      closeSheet('post');
      $('form').reset(); $('fStart').value = '20:00'; $('fEnd').value = '23:00'; $('fCover').value = 'Free';
      await load();
      $('status').textContent = 'Your show is on the map.';
    } catch (ex) { err('Could not post: ' + ex.message); $('postBtn').disabled = false; }
  };

  // ---------- suggest a venue ----------
  function openSuggest() {
    if (!LN.user()) { pendingPost = false; showSignIn(); return; }
    $('sgCity').innerHTML = cities.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    $('sgCity').value = city.id; $('sgErr').textContent = ''; $('sgOk').classList.add('hidden'); $('sgBtn').disabled = false;
    closeSheet('post'); openSheet('suggest');
  }
  $('suggestLink').onclick = openSuggest; $('suggestFromPost').onclick = openSuggest;
  $('sgForm').onsubmit = async e => {
    e.preventDefault();
    const c = cities.find(x => x.id === $('sgCity').value);
    const v = { city_id: c.id, name: $('sgName').value.trim(), address: $('sgAddr').value.trim(), lat: c.lat, lng: c.lng };
    if (!v.name || !v.address) { $('sgErr').textContent = 'Add the venue name and address.'; return; }
    $('sgBtn').disabled = true;
    try { await LN.suggestVenue(v); $('sgOk').classList.remove('hidden'); $('sgForm').reset(); }
    catch (ex) { $('sgErr').textContent = 'Could not send: ' + ex.message; $('sgBtn').disabled = false; }
  };

  // ---------- start ----------
  map = L.map('map', { zoomControl: true, scrollWheelZoom: false }).setView([38.805, -77.047], 16);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);
  layer = L.layerGroup().addTo(map);

  await LN.ready;
  drawAcct();
  try { cities = await LN.cities(); } catch (e) { cities = []; }
  if (!cities.length) { $('shows').innerHTML = '<div class="empty">Could not load towns. Please refresh.</div>'; return; }
  $('cities').innerHTML = cities.map(c => `<button class="chip" data-city="${esc(c.id)}" aria-pressed="false">${esc(c.name)}</button>`).join('');
  $('cities').onclick = e => { const b = e.target.closest('[data-city]'); if (b && b.dataset.city !== city.id) setCity(cities.find(c => c.id === b.dataset.city), true); };
  window.addEventListener('hashchange', () => { const c = pickCityFromHash(); if (c && c.id !== city.id) setCity(c, false); });
  let saved = null; try { saved = localStorage.getItem('ln-city'); } catch (e) {}
  await setCity(pickCityFromHash() || cities.find(c => c.id === saved) || cities[0], false);
  setInterval(load, 120000);
  setInterval(render, 60000);
})();
