// Live Nearby — admin page
(async function () {
  const { H } = LN, $ = H.$, esc = H.esc;
  let cities = [], city = null, venues = [], map = null, layer = null, moving = null, dragMarker = null;
  if (!LN.live) $('demoBanner').classList.remove('hidden');

  function drawAcct() {
    const u = LN.user();
    $('acct').innerHTML = u ? `<span>${esc(u.email || '')}</span><button class="link" id="so">Sign out</button>` : '<a class="link" href="./">Back to the map</a>';
    if (u) $('so').onclick = () => LN.signOut();
  }

  async function gate() {
    drawAcct();
    if (LN.user() && LN.isAdmin()) { $('gate').classList.add('hidden'); $('admin').classList.remove('hidden'); return true; }
    $('admin').classList.add('hidden'); $('gate').classList.remove('hidden');
    $('gate').innerHTML = LN.user()
      ? 'This account is not an admin. Ask the site owner to make you one.'
      : (LN.live ? 'Sign in on the <a href="./">main page</a> first, then come back here.'
                 : 'Demo mode: <button class="link" id="demoIn">sign in as a demo admin</button>');
    if ($('demoIn')) $('demoIn').onclick = async () => { await LN.signIn('demo@livenearby.test'); };
    return false;
  }

  async function loadAll() {
    const all = await LN.venues(null, true);
    venues = all.filter(v => v.city_id === city.id);
    // pending across all towns
    const pend = all.filter(v => !v.approved);
    const cname = id => (cities.find(c => c.id === id) || {}).short || id;
    $('pendingTbl').innerHTML = pend.length
      ? '<tr><th>Venue</th><th>Address</th><th>Town</th><th></th></tr>' + pend.map(v =>
        `<tr><td>${esc(v.name)}</td><td>${esc(v.address)}</td><td>${esc(cname(v.city_id))}</td>
         <td><button class="go" data-approve="${esc(v.id)}">Approve</button><button data-move="${esc(v.id)}">Move pin</button><button class="danger" data-del="${esc(v.id)}">Reject</button></td></tr>`).join('')
      : '<tr><td class="meta">Nothing waiting. New suggestions from bands and venues show up here.</td></tr>';
    $('venueTbl').innerHTML = '<tr><th>Venue</th><th>Address</th><th>Status</th><th></th></tr>' + venues.map(v =>
      `<tr><td>${esc(v.name)}</td><td>${esc(v.address)}</td><td>${v.approved ? 'On the map' : '<span class="pending">Waiting</span>'}</td>
       <td><button data-move="${esc(v.id)}">Move pin</button><button class="danger" data-del="${esc(v.id)}">Delete</button></td></tr>`).join('');
    drawPins();
    const rows = await LN.shows(venues.map(v => v.id));
    const occ = LN.occurrences(rows, 14);
    const seen = new Set();
    const list = occ.filter(o => !seen.has(o.id) && seen.add(o.id));
    const vn = id => (venues.find(v => v.id === id) || {}).name || '';
    $('showTbl').innerHTML = list.length
      ? '<tr><th>When</th><th>Band</th><th>Venue</th><th>Posted as</th><th></th></tr>' + list.map(o =>
        `<tr><td>${esc(H.DAYS[o.day.getDay()])} ${o.day.getMonth() + 1}/${o.day.getDate()} · ${esc(H.fmt(o.start_time))}${o.weekly ? ' (weekly)' : ''}</td>
         <td>${esc(o.band)}</td><td>${esc(vn(o.venue_id))}</td><td>${esc(o.posted_as)}</td>
         <td><button class="danger" data-delshow="${esc(o.id)}">Remove</button></td></tr>`).join('')
      : '<tr><td class="meta">No upcoming shows in this town yet.</td></tr>';
  }

  function drawPins() {
    layer.clearLayers();
    venues.forEach(v => {
      L.marker([v.lat, v.lng], { title: v.name, opacity: v.approved ? 1 : .55 })
        .bindTooltip(v.name, { direction: 'top', offset: [0, -30] }).addTo(layer);
    });
  }

  function startMove(id) {
    const all = venues.find(v => v.id === id);
    if (!all) { $('moveMsg').textContent = 'Switch to that venue’s town first.'; return; }
    moving = all;
    if (dragMarker) dragMarker.remove();
    dragMarker = L.marker([all.lat, all.lng], { draggable: true, autoPan: true, zIndexOffset: 2000 }).addTo(map);
    map.setView([all.lat, all.lng], 18);
    $('moveMsg').textContent = 'Drag the pin to where ' + all.name + ' really is, then save.';
    $('savePin').classList.remove('hidden'); $('cancelPin').classList.remove('hidden');
    $('amap').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function endMove(msg) {
    if (dragMarker) dragMarker.remove();
    dragMarker = null; moving = null;
    $('savePin').classList.add('hidden'); $('cancelPin').classList.add('hidden');
    $('moveMsg').textContent = msg || 'Pick a venue below and press “Move pin”, then drag the pin to the right spot.';
  }
  $('savePin').onclick = async () => {
    const p = dragMarker.getLatLng();
    try { await LN.updateVenue(moving.id, { lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) }); const n = moving.name; endMove('Saved the new position for ' + n + '.'); await loadAll(); }
    catch (e) { $('moveMsg').textContent = 'Could not save: ' + e.message; }
  };
  $('cancelPin').onclick = () => endMove();

  document.body.addEventListener('click', async e => {
    const b = e.target.closest('button[data-approve],button[data-move],button[data-del],button[data-delshow]');
    if (!b) return;
    try {
      if (b.dataset.move) return startMove(b.dataset.move);
      b.disabled = true;
      if (b.dataset.approve) await LN.updateVenue(b.dataset.approve, { approved: true });
      if (b.dataset.del) {
        if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.disabled = false; b.textContent = 'Press again to delete (removes its shows too)'; return; }
        await LN.deleteVenue(b.dataset.del);
      }
      if (b.dataset.delshow) await LN.deleteShow(b.dataset.delshow);
      await loadAll();
    } catch (err) { b.disabled = false; alertLine('Could not do that: ' + err.message); }
  });
  const alertLine = m => { $('moveMsg').textContent = m; };

  $('addForm').onsubmit = async e => {
    e.preventDefault();
    const name = $('addName').value.trim(), address = $('addAddr').value.trim();
    if (!name || !address) { $('addErr').textContent = 'Add a name and address.'; return; }
    $('addErr').textContent = '';
    try {
      const c = map.getCenter();
      await LN.suggestVenue({ city_id: city.id, name, address, lat: +c.lat.toFixed(6), lng: +c.lng.toFixed(6) });
      $('addForm').reset(); await loadAll();
      const v = venues.find(x => x.name === name && x.address === address);
      if (v) { if (!v.approved) await LN.updateVenue(v.id, { approved: true }); await loadAll(); startMove(v.id); }
    } catch (err) { $('addErr').textContent = 'Could not add: ' + err.message; }
  };

  // start
  map = L.map('amap').setView([38.805, -77.047], 16);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
  layer = L.layerGroup().addTo(map);

  await LN.ready;
  cities = await LN.cities();
  $('aCity').innerHTML = cities.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  city = cities[0];
  $('aCity').onchange = async () => { city = cities.find(c => c.id === $('aCity').value); endMove(); map.setView([city.lat, city.lng], city.zoom || 16); await loadAll(); };
  map.setView([city.lat, city.lng], city.zoom || 16);
  LN.onAuth(async () => { if (await gate()) loadAll(); });
  if (await gate()) await loadAll();
})();
