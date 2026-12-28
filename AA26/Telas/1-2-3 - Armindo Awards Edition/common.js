/* Núcleo partilhado: Firebase (ou modo local), sala, utilitários, dados de exemplo */
(function () {
  const qs = new URLSearchParams(location.search);
  const clean = s => (s || '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const ROOM = clean(qs.get('room')) || clean(localStorage.getItem('room123')) || 'sala1';
  localStorage.setItem('room123', ROOM);

  const CFG = window.FIREBASE_CONFIG || {};
  const USE_FB = !!(window.firebase && CFG.apiKey && !/COLOCA/.test(CFG.apiKey) && !/COLOCA/.test(CFG.databaseURL || ''));
  let fbdb = null, offset = 0;
  const LKEY = 'room123:data:' + ROOM;
  const localListeners = [];

  const readLocal = () => { try { return JSON.parse(localStorage.getItem(LKEY)) || {}; } catch (e) { return {}; } };
  const getPath = (o, p) => p.split('/').reduce((a, k) => (a == null ? a : a[k]), o);
  const setPath = (o, p, v) => { const ks = p.split('/'); let c = o; ks.slice(0, -1).forEach(k => c = c[k] = c[k] || {}); c[ks[ks.length - 1]] = v; };
  const delPath = (o, p) => { const ks = p.split('/'); let c = o; for (let i = 0; i < ks.length - 1; i++) { if (c == null || typeof c !== 'object') return; c = c[ks[i]]; } if (c && typeof c === 'object') delete c[ks[ks.length - 1]]; };
  const strip = v => v === undefined ? null : JSON.parse(JSON.stringify(v));
  const notifyLocal = () => localListeners.slice().forEach(l => l());

  if (USE_FB) {
    firebase.initializeApp(CFG);
    fbdb = firebase.database();
    fbdb.ref('.info/serverTimeOffset').on('value', s => offset = s.val() || 0);
  } else {
    window.addEventListener('storage', e => { if (e.key === LKEY) notifyLocal(); });
  }

  const DB = {
    mode: USE_FB ? 'firebase' : 'local',
    room: ROOM,
    now: () => Date.now() + offset,
    listen(path, cb) {
      if (USE_FB) {
        const ref = fbdb.ref(`rooms/${ROOM}/${path}`);
        const handler = s => cb(s.val());
        ref.on('value', handler);
        return () => ref.off('value', handler);
      } else {
        let last;
        const run = () => { const v = getPath(readLocal(), path); const j = JSON.stringify(v); if (j !== last) { last = j; cb(v === undefined ? null : JSON.parse(j || 'null')); } };
        localListeners.push(run); run();
        return () => { const i = localListeners.indexOf(run); if (i >= 0) localListeners.splice(i, 1); };
      }
    },
    set(path, val) {
      val = strip(val);
      if (USE_FB) return fbdb.ref(`rooms/${ROOM}/${path}`).set(val);
      const d = readLocal(); setPath(d, path, val);
      localStorage.setItem(LKEY, JSON.stringify(d));
      notifyLocal();
      return Promise.resolve();
    },
    update(path, obj) {
      obj = strip(obj) || {};
      if (USE_FB) return fbdb.ref(`rooms/${ROOM}/${path}`).update(obj);
      const d = readLocal();
      const cur = getPath(d, path);
      const next = (cur && typeof cur === 'object') ? Object.assign({}, cur) : {};
      Object.keys(obj).forEach(k => { if (obj[k] === null) delete next[k]; else next[k] = obj[k]; });
      setPath(d, path, next);
      localStorage.setItem(LKEY, JSON.stringify(d));
      notifyLocal();
      return Promise.resolve();
    },
    remove(path) {
      if (USE_FB) return fbdb.ref(`rooms/${ROOM}/${path}`).remove();
      const d = readLocal(); delPath(d, path);
      localStorage.setItem(LKEY, JSON.stringify(d));
      notifyLocal();
      return Promise.resolve();
    },
    claim(path, val) {
      val = strip(val);
      if (USE_FB) {
        return fbdb.ref(`rooms/${ROOM}/${path}`).transaction(cur => cur !== null ? undefined : val)
          .then(res => ({ committed: !!res.committed, val: res.snapshot ? res.snapshot.val() : null }));
      }
      const d = readLocal();
      const cur = getPath(d, path);
      if (cur != null) return Promise.resolve({ committed: false, val: cur });
      setPath(d, path, val);
      localStorage.setItem(LKEY, JSON.stringify(d));
      notifyLocal();
      return Promise.resolve({ committed: true, val });
    },
    transact(path, mutator) {
      if (USE_FB) {
        return fbdb.ref(`rooms/${ROOM}/${path}`).transaction(cur => {
          const clone = cur == null ? null : JSON.parse(JSON.stringify(cur));
          const next = mutator(clone);
          if (next === undefined) return;
          return strip(next);
        }).then(res => ({
          committed: !!res.committed,
          val: res.snapshot ? res.snapshot.val() : null
        }));
      }
      const d = readLocal();
      const cur = getPath(d, path);
      const clone = cur == null ? null : JSON.parse(JSON.stringify(cur));
      const next = mutator(clone);
      if (next === undefined) return Promise.resolve({ committed: false, val: cur });
      const cleanVal = strip(next);
      setPath(d, path, cleanVal);
      localStorage.setItem(LKEY, JSON.stringify(d));
      notifyLocal();
      return Promise.resolve({ committed: true, val: cleanVal });
    },
    presence(key, info) {
      const path = `presence/${key}`;
      if (USE_FB) {
        const ref = fbdb.ref(`rooms/${ROOM}/${path}`);
        const connRef = fbdb.ref('.info/connected');
        const handler = s => {
          if (s.val() === true) {
            ref.onDisconnect().remove();
            ref.set(Object.assign({}, strip(info) || {}, { online: true, at: firebase.database.ServerValue.TIMESTAMP }));
          }
        };
        connRef.on('value', handler);
        return () => { connRef.off('value', handler); try { ref.onDisconnect().cancel(); ref.remove(); } catch (e) { } };
      } else {
        const write = () => DB.set(path, Object.assign({}, strip(info) || {}, { online: true, at: Date.now() }));
        const clear = () => { const d = readLocal(); delPath(d, path); localStorage.setItem(LKEY, JSON.stringify(d)); };
        write();
        window.addEventListener('beforeunload', clear);
        return () => { window.removeEventListener('beforeunload', clear); clear(); notifyLocal(); };
      }
    },
    get(path) {
      if (USE_FB) return fbdb.ref(`rooms/${ROOM}/${path}`).once('value').then(s => s.val());
      const v = getPath(readLocal(), path); return Promise.resolve(v === undefined ? null : v);
    }
  };

  const arr = x => !x ? [] : Array.isArray(x) ? x.filter(v => v != null) : Object.values(x);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return s; };

  const COLORS = ['#35c8ff', '#ff4fb0', '#7dff5a', '#ffb400', '#a66bff', '#ff5a4d'];

  const EXAMPLE = {
    teams: [
      { id: 't1', name: 'Dupla Ciano', color: COLORS[0], p1: 'Jogador 1', p2: 'Jogador 2' },
      { id: 't2', name: 'Dupla Magenta', color: COLORS[1], p1: 'Jogador 3', p2: 'Jogador 4' },
      { id: 't3', name: 'Dupla Lima', color: COLORS[2], p1: 'Jogador 5', p2: 'Jogador 6' }
    ],
    pts: { quiz: 1, quiz123: 2, wrong: 1, answerSec: 10, who: 3, whoSec: 90, whoMax: 12, c1: 3, c2: 2, c3: 1, singBonus: 2 },
    quiz: [
      { cat: 'Geografia', q: 'Qual é a capital da Austrália?', a: 'Camberra', t123: false },
      { cat: 'Geografia', q: 'Qual é o rio mais longo de Portugal (dentro do país)?', a: 'Mondego', t123: false },
      { cat: 'Ciência', q: 'Qual é o planeta mais perto do Sol?', a: 'Mercúrio', t123: true },
      { cat: 'Ciência', q: 'Qual é o símbolo químico do ouro?', a: 'Au', t123: false },
      { cat: 'História', q: 'Em que ano foi o 25 de Abril?', a: '1974', t123: false },
      { cat: 'História', q: 'Quem pintou a Mona Lisa?', a: 'Leonardo da Vinci', t123: true },
      { cat: 'Cinema', q: 'Como se chama o robô amarelo da Pixar que limpa o planeta?', a: 'WALL-E', t123: false },
      { cat: 'Desporto', q: 'Quantos jogadores tem uma equipa de voleibol em campo?', a: '6', t123: false },
      { cat: 'Música', q: 'Qual a banda de "Bohemian Rhapsody"?', a: 'Queen', t123: true },
      { cat: 'Geral', q: 'Quantos lados tem um hexágono?', a: '6', t123: false }
    ],
    sudden: [
      { q: 'Quantos metros mede a Torre Eiffel (com antena)?', a: 330 },
      { q: 'Em que ano chegou o Homem à Lua?', a: 1969 },
      { q: 'Quantos habitantes tem Portugal (em milhões)?', a: 10.4 }
    ],
    who: [
      { cat: 'Animal', name: 'Pinguim' }, { cat: 'Personagem', name: 'Super-Homem' },
      { cat: 'Personagem', name: 'Shrek' }, { cat: 'Pessoa', name: 'Cristiano Ronaldo' },
      { cat: 'Pessoa', name: 'Albert Einstein' }, { cat: 'Animal', name: 'Girafa' },
      { cat: 'Personagem', name: 'Harry Potter' }, { cat: 'Objeto', name: 'Frigorífico' },
      { cat: 'Pessoa', name: 'Fernando Pessoa' }, { cat: 'Personagem', name: 'Homem-Aranha' },
      { cat: 'Animal', name: 'Polvo' }, { cat: 'Objeto', name: 'Guarda-chuva' }
    ],
    clips: [
      { type: 'som', answer: 'Torradeira a saltar', url: '' },
      { type: 'som', answer: 'Chaleira a ferver', url: '' },
      { type: 'musica', answer: 'Título / artista da música', url: '', lyrics: 'Continuação da letra...' },
      { type: 'som', answer: 'Despertador', url: '' }
    ]
  };

  // efeitos sonoros simples (WebAudio)
  let actx;
  function beep(kind) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const seq = { ok: [[660, .1], [880, .18]], bad: [[220, .2], [150, .3]], buzz: [[500, .08], [500, .08], [800, .2]], tick: [[900, .05]], start: [[440, .1], [660, .1], [990, .25]] }[kind] || [];
      let t = actx.currentTime;
      seq.forEach(([f, d]) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = kind === 'bad' ? 'sawtooth' : 'square'; o.frequency.value = f;
        g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
        o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + d); t += d;
      });
    } catch (e) { }
  }

  const TCH = 'abcdefghjkmnpqrstuvwxyz23456789';
  function genToken(used) {
    const s = used || new Set();
    let tok = '';
    do {
      tok = '';
      for (let i = 0; i < 6; i++) tok += TCH[Math.floor(Math.random() * TCH.length)];
    } while (s.has(tok));
    s.add(tok);
    return tok;
  }
  function ensureTokens(cfg) {
    if (!cfg) return false;
    const list = arr(cfg.teams);
    const used = new Set();
    let changed = false;
    list.forEach(t => { if (t.k1) used.add(t.k1); if (t.k2) used.add(t.k2); });
    const seen = new Set();
    list.forEach(t => {
      if (!t.k1 || seen.has(t.k1)) { t.k1 = genToken(used); changed = true; }
      seen.add(t.k1);
      if (!t.k2 || seen.has(t.k2)) { t.k2 = genToken(used); changed = true; }
      seen.add(t.k2);
    });
    return changed;
  }
  function playerUrl(token) {
    const base = location.href.replace(/[^/]*$/, '').split('?')[0];
    return `${base}jogador.html?room=${ROOM}&k=${encodeURIComponent(token || '')}`;
  }

  const PLAYER_CAMS = ['armindo_jog1_p1k26', 'armindo_jog2_p2k26', 'armindo_jog3_p3k26', 'armindo_jog4_p4k26'];
  function playerCamSlot(teamsList, teamIdx, pIdx) {
    const list = arr(teamsList);
    if (teamIdx < 0 || teamIdx >= list.length) return -1;
    const singlePlayerTeams = list.length >= 3 && list.every(t => !String(t.p2 || '').trim());
    const slot = singlePlayerTeams ? (pIdx === 0 ? teamIdx : -1) : (teamIdx * 2 + pIdx);
    return (slot >= 0 && slot < 4) ? slot : -1;
  }

  window.G123 = { DB, arr, esc, fmt, COLORS, EXAMPLE, beep, ROOM, genToken, ensureTokens, playerUrl, PLAYER_CAMS, playerCamSlot };
})();
