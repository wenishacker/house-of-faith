(function () {
  const $ = s => document.querySelector(s);
  const SC = window.SCENES, IT = window.ITEMS, TOUR = window.TOUR;
  let IMG_AR = 4 / 3; const ZOOM = 1.06;
  const DEF = JSON.parse(JSON.stringify({ SC, IT }));
  
  // ---------- Edits: stored as {items:{id:{title,body,why}}, spots:{scene:[{x,y}]}} ----------
  let edits = { items: {}, spots: {} };
  function applyEdits() {
    for (const id in edits.items) if (IT[id]) Object.assign(IT[id], edits.items[id]);
    for (const s in edits.spots) if (SC[s]) edits.spots[s].forEach((p, i) => { if (p && SC[s].spots[i]) Object.assign(SC[s].spots[i], p); });
  }
  let saveT; function save() { clearTimeout(saveT); saveT = setTimeout(async () => { try { location.hash = 'e=' + await pack(edits); } catch (e) {} }, 600); }
  const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function pack(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    if (window.CompressionStream) { const cs = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw')); return 'z' + b64u(await new Response(cs).arrayBuffer()); }
    return 'j' + b64u(bytes);
  }
  async function unpack(s) {
    const raw = unb64u(s.slice(1));
    if (s[0] === 'z') { const ds = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')); return JSON.parse(await new Response(ds).text()); }
    return JSON.parse(new TextDecoder().decode(raw));
  }
  let fromLink = false;
  async function loadEdits() {
    const m = location.hash.match(/e=([\w-]+)/);
    if (m) { try { edits = await unpack(m[1]); fromLink = true; } catch (e) {} }
    edits.items = edits.items || {}; edits.spots = edits.spots || {};
    applyEdits();
  }

  // ---------- Layout / mouse look ----------
  const layer = $('#layer'), img = $('#sceneImg'), spotsEl = $('#spots'), wrap = $('#layerWrap');
  let W, H, mx = 0, my = 0, cx = 0, cy = 0;
  function size() {
    const vw = innerWidth, vh = innerHeight;
    if (IMG_AR < 1.2 && vw / vh > 1) { H = vh * 1.12; W = H * IMG_AR; }
    else { W = Math.max(vw, vh * IMG_AR) * ZOOM; H = W / IMG_AR; }
    layer.style.width = W + 'px'; layer.style.height = H + 'px';
  }
  addEventListener('resize', size); size();
  img.addEventListener('load', () => { IMG_AR = img.naturalWidth / img.naturalHeight; size(); });
  addEventListener('mousemove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; });
  addEventListener('wheel', e => { if (e.target.closest('#panel,.overlay')) return; my = Math.max(-1, Math.min(1, my + e.deltaY / 600)); }, { passive: true });
  let touchStart = null;
  addEventListener('touchstart', e => { touchStart = [e.touches[0].clientX, e.touches[0].clientY, mx, my]; }, { passive: true });
  addEventListener('touchmove', e => { if (!touchStart) return; mx = Math.max(-1, Math.min(1, touchStart[2] - (e.touches[0].clientX - touchStart[0]) / innerWidth * 3)); my = Math.max(-1, Math.min(1, touchStart[3] - (e.touches[0].clientY - touchStart[1]) / innerHeight * 3)); }, { passive: true });
  function loop() {
    cx += (mx - cx) * 0.045; cy += (my - cy) * 0.045;
    const ox = Math.max(0, (W - innerWidth) / 2), oy = Math.max(0, (H - innerHeight) / 2);
    layer.style.transform = `translate(${-W / 2 - cx * ox}px, ${-H / 2 - cy * oy}px)`;
    drawFx();
    requestAnimationFrame(loop);
  }

  // ---------- FX canvas ----------
  const cv = $('#fx'), g = cv.getContext('2d'); let parts = [], fxMode = 'none', DPR = Math.min(devicePixelRatio || 1, 2);
  function fxSize() { cv.width = innerWidth * DPR; cv.height = innerHeight * DPR; }
  addEventListener('resize', fxSize); fxSize();
  function setFx(mode) {
    fxMode = mode; parts = [];
    const n = mode === 'snow' ? 260 : mode === 'dust' ? 70 : mode === 'fog' ? 14 : mode === 'fire' ? 40 : 0;
    for (let i = 0; i < n; i++) parts.push(newPart(true));
  }
  function newPart(init) {
    const w = cv.width, h = cv.height;
    if (fxMode === 'snow') return { x: Math.random() * w, y: init ? Math.random() * h : -10, r: (Math.random() * 2.2 + .6) * DPR, s: (Math.random() * .9 + .4) * DPR, d: Math.random() * 6.28, a: Math.random() * .6 + .35 };
    if (fxMode === 'dust') return { x: Math.random() * w, y: Math.random() * h, r: (Math.random() * 1.6 + .4) * DPR, s: (Math.random() * .15 + .03) * DPR, d: Math.random() * 6.28, a: Math.random() * .35 + .1 };
    if (fxMode === 'fire') return { x: w * (.5 + Math.random() * .12) , y: init ? h * (.4 + Math.random() * .2) : h * .58, r: (Math.random() * 1.4 + .5) * DPR, s: (Math.random() * .8 + .3) * DPR, d: Math.random() * 6.28, a: Math.random() * .8 + .2, life: 1 };
    return { x: Math.random() * w, y: h * (.55 + Math.random() * .45), r: (Math.random() * 260 + 200) * DPR, s: (Math.random() * .25 + .08) * DPR * (Math.random() < .5 ? -1 : 1), a: Math.random() * .09 + .04 };
  }
  function drawFx() {
    const w = cv.width, h = cv.height; g.clearRect(0, 0, w, h); if (fxMode === 'none') return;
    const px = -cx * 30 * DPR;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (fxMode === 'snow') { p.d += .01; p.y += p.s; p.x += Math.sin(p.d) * .4 * DPR; if (p.y > h + 10) parts[i] = newPart(); g.fillStyle = `rgba(255,255,255,${p.a})`; g.beginPath(); g.arc(p.x + px * (p.r / 2), p.y, p.r, 0, 6.28); g.fill(); }
      else if (fxMode === 'dust') { p.d += .004; p.x += Math.cos(p.d) * p.s; p.y += Math.sin(p.d * 1.3) * p.s; const a = p.a * (.6 + .4 * Math.sin(p.d * 5)); g.fillStyle = `rgba(255,225,170,${a})`; g.beginPath(); g.arc((p.x + px) % w, p.y, p.r, 0, 6.28); g.fill(); }
      else if (fxMode === 'fire') { p.y -= p.s; p.x += Math.sin(p.d += .08) * .6 * DPR; p.life -= .006; if (p.life <= 0) parts[i] = newPart(); g.fillStyle = `rgba(255,${150 + 80 * p.life | 0},80,${p.a * p.life})`; g.beginPath(); g.arc(p.x + px, p.y, p.r, 0, 6.28); g.fill(); }
      else { p.x += p.s; if (p.x < -p.r) p.x = w + p.r; if (p.x > w + p.r) p.x = -p.r; const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r); gr.addColorStop(0, `rgba(170,190,215,${p.a})`); gr.addColorStop(1, 'rgba(170,190,215,0)'); g.fillStyle = gr; g.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); }
    }
  }

  // ---------- Scenes ----------
  const visited = new Set(); let cur = null, seen = new Set(), busy = false;
  const allItems = Object.keys(IT);
  function markSeen(id) { seen.add(id); updateProgress(); }
  function updateProgress() { const n = allItems.filter(i => seen.has(i)).length; $('#progFill').style.width = (n / allItems.length * 100) + '%'; $('#progText').textContent = `${n} / ${allItems.length} discovered`; }
  function renderSpots() {
    const sc = SC[cur]; spotsEl.innerHTML = '';
    sc.spots.forEach((s, i) => {
      const el = document.createElement('div');
      const it = s.t === 'item' ? IT[s.id] : null;
      el.className = 'spot ' + s.t + ((s.dark || (it && it.dark)) ? ' dark' : '') + (s.t === 'item' && seen.has(s.id) ? ' seen' : '');
      el.style.left = s.x + '%'; el.style.top = s.y + '%';
      const label = s.t === 'door' ? s.label : (it.kind + ' · ' + shortTitle(it.title));
      el.innerHTML = `<div class="dot"></div><div class="tag">${esc(label)}</div><button class="hit" aria-label="${esc(label)}"></button>`;
      const hit = el.querySelector('.hit');
      hit.addEventListener('click', e => { if (dragMoved) return; e.stopPropagation(); s.t === 'door' ? go(s.to, s) : openItem(s.id); });
      hit.addEventListener('mouseenter', () => window.Music && Music.chime && 0);
      hit.addEventListener('pointerdown', e => startDrag(e, el, i));
      spotsEl.appendChild(el);
    });
  }
  const shortTitle = t => t.replace(/^(Milestone \d+|Blessing|Gift|Struggle):\s*/, '');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function setScene(id) {
    cur = id; const sc = SC[id];
    img.src = sc.img; $('#bgBlur').style.backgroundImage = `url(${sc.img})`; if (img.naturalWidth && img.complete) { IMG_AR = img.naturalWidth / img.naturalHeight; size(); }
    $('#locName').textContent = sc.name; $('#locSub').textContent = sc.sub;
    $('#fxTint').className = sc.fx === 'fire' ? 'fire' : '';
    document.body.classList.toggle('dark', sc.mood === 'dark');
    setFx(sc.fx); Music.setMood(sc.mood); renderSpots(); renderPlan();
    const firstVisit = !visited.has(id); visited.add(id);
    clearTimeout(tt); $('#tooltip').classList.remove('on');
    if (firstVisit && started) hint(id === 'entry' ? 'Move your mouse to look up and around. Every door leads somewhere.' : id === 'darkroom' ? 'Look closer.' : 'Move your mouse to look around the room.');
  }
  function go(to, spot, cb) {
    if (busy || to === cur) { cb && cb(); return; }
    busy = true; closePanel();
    const dark = SC[to].mood === 'dark';
    Music.whoosh(dark);
    if (spot) {
      const r = spotsEl.children[SC[cur].spots.indexOf(spot)]?.getBoundingClientRect();
      if (r) wrap.style.transformOrigin = `${r.left + r.width / 2}px ${r.top + r.height / 2}px`;
    } else wrap.style.transformOrigin = '50% 50%';
    wrap.style.transform = 'scale(2.4)'; wrap.style.filter = 'blur(6px) brightness(.6)'; $('#flash').classList.add('on');
    setTimeout(() => {
      const pre = new Image(); pre.onload = pre.onerror = () => {
        wrap.style.transition = 'none'; wrap.style.transformOrigin = '50% 50%'; wrap.style.transform = 'scale(1.18)';
        setScene(to); mx = my = cx = cy = 0;
        requestAnimationFrame(() => requestAnimationFrame(() => {
          wrap.style.transition = ''; wrap.style.transform = 'scale(1)'; wrap.style.filter = ''; $('#flash').classList.remove('on');
          setTimeout(() => { busy = false; cb && cb(); }, 900);
        }));
      }; pre.src = SC[to].img;
    }, 1100);
  }

  // ---------- Panel ----------
  const panel = $('#panel'); let openId = null, touring = false;
  function sceneOf(id) { for (const k in SC) if (SC[k].spots.some(s => s.id === id)) return k; }
  function openItem(id) {
    const it = IT[id]; openId = id;
    $('#pKind').textContent = it.kind === 'Sin' ? 'Generational sin' : it.kind === 'Gift' ? 'Spiritual gift' : it.kind === 'Blessing' ? 'Blessing' : it.kind === 'Person' ? 'Person of influence' : it.kind === 'Symbol' ? 'The singular symbol' : it.kind === 'History' ? 'Family history' : it.kind;
    $('#pTitle').textContent = it.title; $('#pText').textContent = it.body; $('#pWhy').textContent = it.why; $('.p-why').style.display = it.why || editing ? '' : 'none';
    const ph = $('#pPhoto'); if (it.photo) { ph.classList.add('on'); const im = ph.querySelector('img'); im.src = it.photo; im.style.animation = 'none'; im.offsetHeight; im.style.animation = ''; } else ph.classList.remove('on');
    panel.classList.toggle('dark', !!it.dark); panel.classList.add('open'); panel.setAttribute('aria-hidden', 'false');
    const body = panel.querySelector('.p-body'); [...body.children].forEach(c => { c.style.animation = 'none'; c.offsetHeight; c.style.animation = ''; }); body.scrollTop = 0;
    setEditable(); markSeen(id); Music.chime(); renderSpots(); updateNav();
  }
  function closePanel() { panel.classList.remove('open'); panel.setAttribute('aria-hidden', 'true'); openId = null; }
  $('#panelClose').onclick = () => { closePanel(); touring = false; updateTourBtn(); };
  $('#pPhoto').onclick = () => { $('#lightbox img').src = $('#pPhoto img').src; $('#lightbox').classList.add('on'); };
  $('#lightbox').onclick = () => $('#lightbox').classList.remove('on');

  function tourIndex() { return TOUR.indexOf(openId); }
  function updateNav() {
    const i = tourIndex();
    $('#tourCount').textContent = i >= 0 ? `${i} of ${TOUR.length - 1}` : '';
    $('#prevBtn').style.visibility = i > 1 ? 'visible' : 'hidden';
    $('#nextBtn').textContent = i === TOUR.length - 1 ? 'Open the key →' : 'Next →';
  }
  function route(from, to) {
    const prev = { [from]: null }, q = [from];
    while (q.length) { const c = q.shift(); if (c === to) break; SC[c].spots.forEach(s => { if (s.t === 'door' && !(s.to in prev)) { prev[s.to] = c; q.push(s.to); } }); }
    const path = []; for (let c = to; c && c !== from; c = prev[c]) path.unshift(c); return path;
  }
  function walkTo(sc, cb) {
    const path = route(cur, sc);
    const step = () => { if (!path.length) return cb && cb(); const nx = path.shift(); go(nx, SC[cur].spots.find(s => s.t === 'door' && s.to === nx), () => setTimeout(step, path.length ? 250 : 0)); };
    step();
  }
  function tourTo(i) {
    const step = TOUR[i]; if (!step) return;
    if (step === 'exterior') { walkTo('exterior'); return; }
    const sc = sceneOf(step);
    if (sc === cur) openItem(step); else { closePanel(); walkTo(sc, () => setTimeout(() => openItem(step), 150)); }
  }
  $('#nextBtn').onclick = () => { const i = tourIndex(); if (i === TOUR.length - 1) { openKey(); return; } tourTo(i < 0 ? 1 : i + 1); };
  $('#prevBtn').onclick = () => { const i = tourIndex(); if (i > 1) tourTo(i - 1); };
  function startTour() { touring = true; updateTourBtn(); tourTo(1); }
  function updateTourBtn() { $('#tourBtn').classList.toggle('on', touring); }
  $('#tourBtn').onclick = startTour;

  // ---------- Floor plan ----------
  const PLAN = [['bedroom', 1, 1], ['hallway', 2, 1], ['darkroom', 3, 1], ['family', 1, 2], ['entry', 2, 2], ['kitchen', 3, 2], ['exterior', 1, 3], ['dining', 2, 3], ['patio', 3, 3]];
  function renderPlan() {
    $('#plan').innerHTML = PLAN.map(([k, c, r]) => `<button class="room ${k === cur ? 'here' : ''}" data-room="${k}" style="grid-column:${c};grid-row:${r};background-image:url(${SC[k].img})"><b>${SC[k].name}</b><small>${SC[k].sub}</small></button>`).join('');
    $('#plan').querySelectorAll('.room').forEach(b => b.onclick = () => { closeOv(); walkTo(b.dataset.room); });
  }
  $('#mapBtn').onclick = () => $('#map').classList.add('on');
  function closeOv() { document.querySelectorAll('.overlay').forEach(o => o.classList.remove('on')); }
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = closeOv);
  document.querySelectorAll('.overlay').forEach(o => o.addEventListener('click', e => { if (e.target === o) closeOv(); }));

  // ---------- Key ----------
  function openKey() {
    const groups = [['Person', 'People of influence'], ['Milestone', 'Significant milestones'], ['Gift', 'Spiritual gifts'], ['Blessing', 'Blessings'], ['Sin', 'Generational sins'], ['History', 'Family history']];
    const s = IT.regents;
    let h = `<div class="key-sec"><h3>The singular symbol · ${esc(s.title)}</h3><p class="key-sym">${esc(s.why)}</p><p style="color:var(--muted);font-size:14px;line-height:1.6">${esc(s.body)}</p></div>`;
    if (window.BRIDESHEAD) h += `<div class="key-sec"><h3>Connections to Brideshead Revisited</h3><div class="key-grid">` + BRIDESHEAD.map(c => `<div class="key-item lit"><b>${esc(c.t)}</b><p>${esc(c.b)}</p></div>`).join('') + '</div></div>';
    groups.forEach(([k, label]) => {
      let ids = allItems.filter(i => IT[i].kind === k); if (k === 'Milestone') ids.sort((a, b) => IT[a].n - IT[b].n);
      h += `<div class="key-sec"><h3>${label}</h3><div class="key-grid">` + ids.map(i => `<div class="key-item" data-id="${i}"><b>${esc(IT[i].title)}</b><p>${esc(IT[i].body)}</p>${IT[i].why ? `<p style="margin-top:8px"><i>${esc(IT[i].why)}</i></p>` : ''}<div class="where">Found in: ${SC[sceneOf(i)].name}</div></div>`).join('') + '</div></div>';
    });
    $('#keyBody').innerHTML = h;
    $('#keyBody').querySelectorAll('.key-item').forEach(el => el.onclick = () => { closeOv(); const id = el.dataset.id, sc = sceneOf(id); sc === cur ? openItem(id) : walkTo(sc, () => openItem(id)); });
    $('#key').classList.add('on');
  }
  $('#keyBtn').onclick = openKey;
  $('#printKey').onclick = () => window.print();

  // ---------- Edit mode ----------
  let editing = false;
  function setEditable() { panel.querySelectorAll('[data-f]').forEach(el => { if (!editing) { el.contentEditable = 'false'; return; } try { el.contentEditable = 'plaintext-only'; } catch (e) { el.contentEditable = 'true'; } }); }
  panel.querySelectorAll('[data-f]').forEach(el => el.addEventListener('input', () => {
    if (!openId) return; const f = el.dataset.f, v = el.innerText.trim();
    IT[openId][f] = v; (edits.items[openId] = edits.items[openId] || {})[f] = v; save();
  }));
  function setEditing(on) { editing = on; document.body.classList.toggle('editing', on); $('#editBtn').classList.toggle('on', on); setEditable(); if (on && !openId && cur === 'darkroom') openItem('m3'); }
  $('#editBtn').onclick = () => setEditing(!editing);
  $('#doneBtn').onclick = () => setEditing(false);
  $('#resetBtn').onclick = () => { if (!confirmInline()) return; edits = { items: {}, spots: {} }; location.hash = ''; location.reload(); };
  let resetArmed = 0; function confirmInline() { if (Date.now() - resetArmed < 3000) return true; resetArmed = Date.now(); toast('Click Reset again to erase all edits'); return false; }
  $('#shareBtn').onclick = async () => {
    const url = location.href.split('#')[0] + '#e=' + await pack(edits);
    try { await navigator.clipboard.writeText(url); toast('Link copied. Submit this link so your edits show up.'); }
    catch (e) { prompt('Copy this link:', url); }
  };
  // drag hotspots in edit mode
  let drag = null, dragMoved = false;
  function startDrag(e, el, i) {
    if (!editing) return; e.preventDefault(); dragMoved = false;
    drag = { el, i, sx: e.clientX, sy: e.clientY };
    el.querySelector('.hit').setPointerCapture(e.pointerId);
  }
  addEventListener('pointermove', e => {
    if (!drag) return; if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 4) dragMoved = true; if (!dragMoved) return;
    const r = layer.getBoundingClientRect(); const x = Math.max(1, Math.min(99, (e.clientX - r.left) / r.width * 100)), y = Math.max(1, Math.min(99, (e.clientY - r.top) / r.height * 100));
    drag.el.style.left = x + '%'; drag.el.style.top = y + '%'; drag.x = x; drag.y = y;
  });
  addEventListener('pointerup', () => {
    if (!drag) return; const d = drag; drag = null;
    if (dragMoved && d.x != null) { const s = SC[cur].spots[d.i]; s.x = +d.x.toFixed(1); s.y = +d.y.toFixed(1); (edits.spots[cur] = edits.spots[cur] || [])[d.i] = { x: s.x, y: s.y }; save(); }
    setTimeout(() => dragMoved = false, 0);
  });

  // ---------- UI helpers ----------
  let tt; function hint(t) { const el = $('#tooltip'); el.textContent = t; el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), 4200); }
  let tst; function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(tst); tst = setTimeout(() => el.classList.remove('on'), 3200); }
  $('#vol').oninput = e => Music.setVolume(+e.target.value);
  $('#muteBtn').onclick = () => { const m = Music.toggleMute(); $('#muteBtn').style.opacity = m ? .45 : 1; $('#muteBtn').textContent = m ? '♪̸' : '♪'; };
  addEventListener('keydown', e => {
    if (editing && e.target.isContentEditable) return;
    if (e.key === 'Escape') { closeOv(); closePanel(); $('#lightbox').classList.remove('on'); }
    if (e.key === 'ArrowRight' && openId) $('#nextBtn').click();
    if (e.key === 'ArrowLeft' && openId) $('#prevBtn').click();
  });

  // ---------- Start ----------
  let started = false;
  function begin(tour) {
    if (started) return; started = true;
    Music.start(); Music.setVolume(+$('#vol').value);
    $('#intro').classList.add('gone'); document.body.classList.add('started');
    setTimeout(() => tour ? startTour() : hint('Click the front door to go inside.'), 900);
  }
  $('#enterBtn').onclick = () => begin(false);
  $('#tourBtnIntro').onclick = () => begin(true);

  if (!/edit/.test(location.search + location.hash)) $('#editBtn').style.display = 'none';
  loadEdits().then(() => {
    setScene('exterior'); updateProgress(); loop();
    if (/[?&]edit/.test(location.search)) { begin(false); setEditing(true); }
  });
  window.__hof = { go, walkTo, openItem, setEditing, get cur() { return cur; } };
})();
