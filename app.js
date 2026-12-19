/*!
 * NeoNota – perheen terveyspäiväkirja
 * (c) 2026 Tuomas Ojanperä. MIT-lisenssi.
 * Tiedot tallentuvat vain tämän laitteen selaimeen. Sovellus kirjaa ja laskee,
 * mutta ei tulkitse arvoja eikä anna hoitosuosituksia.
 */
'use strict';
const APP_VERSION = '1.1.0';
const STORE_KEY = 'neonota.v1';

// ---------- apufunktiot ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const localISO = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dayKey = (d = new Date()) => localISO(d).slice(0, 10);
const parseLocal = s => { const [date, time = '00:00'] = String(s).split('T'); const [y, m, dd] = date.split('-').map(Number); const [h, mi] = time.split(':').map(Number); return new Date(y, m - 1, dd, h || 0, mi || 0); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / 864e5);
const WD = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'];
const MONTHS = ['tammi', 'helmi', 'maalis', 'huhti', 'touko', 'kesä', 'heinä', 'elo', 'syys', 'loka', 'marras', 'joulu'];
const fmtDate = s => { const d = parseLocal(s); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`; };
const fmtDay = s => { const d = parseLocal(s); return `${WD[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.`; };
const fmtTime = s => String(s).slice(11, 16).replace(':', '.');
const num = v => { if (v === '' || v == null) return null; const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
const fmtN = (n, dec = 0) => (n == null || isNaN(n)) ? '–' : n.toFixed(dec).replace('.', ',');
const avg = a => { const v = a.filter(x => x != null && !isNaN(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const minutesOf = s => { const t = String(s).slice(11, 16).split(':').map(Number); return t[0] * 60 + t[1]; };
const fmtHM = h => h == null ? '–' : `${Math.floor(h)} h ${pad(Math.round((h - Math.floor(h)) * 60))} min`;
const sleepHours = (bed, wake) => Math.round((parseLocal(wake) - parseLocal(bed)) / 36e5 * 100) / 100;
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;

function toast(msg, ms = 2400) {
  document.querySelectorAll('.toast').forEach(x => x.remove());
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// ---------- tila ----------
const defaultState = () => ({ version: 1, people: [], activePerson: null, entries: [], plans: [], custom: { triggers: [], meds: [], measures: [] }, lastBackup: null, sleeping: {} });
let state = load();
function load() {
  try { const s = JSON.parse(localStorage.getItem(STORE_KEY)); if (s && s.version) { const d = defaultState(); return { ...d, ...s, custom: { ...d.custom, ...(s.custom || {}) } }; } } catch (e) { console.error(e); }
  return defaultState();
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch (e) { alert('Tallennus epäonnistui: laitteen tallennustila voi olla täynnä. Ota varmuuskopio.'); }
}
const person = id => state.people.find(p => p.id === id);
const activePerson = () => person(state.activePerson) || state.people[0] || null;
const ALL_TILES = ['headache', 'pef', 'bp', 'spo2', 'weight', 'med', 'mood', 'sleep', 'temp', 'note', 'symptom', 'glucose', 'custom'];
const DEFAULT_TILES = ['headache', 'pef', 'bp', 'spo2', 'weight', 'med', 'mood', 'sleep', 'temp', 'note'];
const tilesOf = p => (p && Array.isArray(p.tiles) ? p.tiles.filter(t => ALL_TILES.includes(t)) : DEFAULT_TILES);
const COLORS = ['#2f6fd6', '#e05a47', '#2e9d62', '#9c5bd6', '#d68a2f', '#1f9bb0', '#c74c8a'];

// ---------- kirjaustyypit ----------
const TYPES = {
  headache: { label: 'Päänsärky', ic: '🤕' },
  symptom: { label: 'Muu oire', ic: '🤒' },
  pef: { label: 'PEF', ic: '🌬️' },
  bp: { label: 'Verenpaine', ic: '❤️' },
  spo2: { label: 'Happisaturaatio', ic: '🫁' },
  weight: { label: 'Paino', ic: '⚖️' },
  temp: { label: 'Lämpö', ic: '🌡️' },
  glucose: { label: 'Verensokeri', ic: '🩸' },
  custom: { label: 'Oma mittaus', ic: '📏' },
  med: { label: 'Lääke', ic: '💊' },
  sleep: { label: 'Uni', ic: '😴' },
  mood: { label: 'Päivän vointi', ic: '🙂' },
  note: { label: 'Muistiinpano', ic: '📝' },
};
const MED_DEFAULTS = ['Ibuprofeeni (Burana)', 'Parasetamoli (Panadol)'];
const TRIGGERS = ['Stressi tai jännitys', 'Huono tai lyhyt uni', 'Liian vähän juomista', 'Nälkä tai väliin jäänyt ateria', 'Ruutuaika', 'Hajut', 'Riita tai ikävä sanominen', 'Kova melu', 'Liikunta', 'Kirkas valo', 'Sairastuminen'];
const DURATIONS = [['15', 'alle 30 min'], ['45', '30–60 min'], ['90', '1–2 h'], ['180', '2–4 h'], ['480', '4–12 h'], ['900', 'yli 12 h'], ['-1', 'jatkuu yhä']];
const durLabel = v => (DURATIONS.find(d => d[0] === String(v)) || [0, ''])[1];
const TIMING = ['Aamu', 'Ilta', 'Muu'];

const tsField = { k: 'ts', label: 'Aika', type: 'datetime', w: 'fw' };
const notesField = { k: 'notes', label: 'Lisätiedot', type: 'textarea', w: 'fw', ph: 'Vapaaehtoinen' };
const FORMS = {
  headache: [
    { k: 'ts', label: 'Milloin alkoi?', type: 'datetime', w: 'fw' },
    { k: 'intensity', label: 'Kuinka kovaa sattui?', type: 'face', w: 'fw' },
    { k: 'duration', label: 'Kesto', type: 'radio', options: DURATIONS, w: 'fw' },
    { k: 'location', label: 'Missä kohtaa?', type: 'chips', options: ['Otsa', 'Ohimot', 'Takaraivo', 'Päälaki', 'Koko pää', 'Toinen puoli', 'Silmän takana', 'Niska'], w: 'fw' },
    { k: 'quality', label: 'Millaista kipu oli?', type: 'radio', options: ['Jomottava', 'Sykkivä', 'Puristava', 'Pistävä', 'En osaa sanoa'], w: 'fw' },
    { k: 'symptoms', label: 'Muut oireet', type: 'chips', options: ['Pahoinvointi', 'Oksentelu', 'Valonarkuus', 'Ääniherkkyys', 'Huimaus', 'Näköhäiriöt', 'Väsymys', 'Vatsakipu'], w: 'fw' },
    { k: 'triggers', label: 'Mahdolliset laukaisijat', type: 'chips', options: () => [...TRIGGERS, ...state.custom.triggers], addOwn: 'triggers', w: 'fw' },
    { k: 'med', label: 'Lääke', type: 'text', list: 'meds', ph: 'Esim. Burana', w: 'fh' },
    { k: 'dose', label: 'Annos', type: 'text', ph: 'Esim. 200 mg', w: 'fh' },
    { k: 'medHelped', label: 'Auttoiko lääke?', type: 'radio', options: ['Auttoi', 'Auttoi vähän', 'Ei auttanut'], w: 'fw' },
    { k: 'impact', label: 'Vaikutus päivään', type: 'radio', options: ['Ei haitannut', 'Haittasi vähän', 'Joutui lopettamaan tekemisen', 'Jäi pois koulusta tai töistä'], w: 'fw' },
    notesField,
  ],
  symptom: [tsField, { k: 'what', label: 'Oire', type: 'text', ph: 'Esim. vatsakipu, yskä', w: 'fw', req: 1 }, { k: 'intensity', label: 'Voimakkuus', type: 'face', w: 'fw' }, { k: 'duration', label: 'Kesto', type: 'text', ph: 'Esim. 2 h', w: 'fw' }, notesField],
  pef: [tsField, { k: 'timing', label: 'Mittauskerta', type: 'radio', options: TIMING, w: 'fw' },
    { k: 'b1', label: '1. puhallus', type: 'number', unit: 'l/min', w: 'ft', min: 50, max: 900 }, { k: 'b2', label: '2. puhallus', type: 'number', unit: 'l/min', w: 'ft', min: 50, max: 900 }, { k: 'b3', label: '3. puhallus', type: 'number', unit: 'l/min', w: 'ft', min: 50, max: 900 },
    { k: 'post', label: 'Mitattu avaavan lääkkeen jälkeen', type: 'check', w: 'fw' },
    { k: 'symptoms', label: 'Oireet', type: 'chips', options: ['Yskä', 'Hengenahdistus', 'Vinkuna', 'Limaisuus', 'Yöheräily'], w: 'fw' }, notesField],
  bp: [tsField, { k: 'timing', label: 'Mittauskerta', type: 'radio', options: TIMING, w: 'fw' },
    { k: 's1', label: '1. yläpaine', type: 'number', unit: 'mmHg', w: 'ft', min: 50, max: 260 }, { k: 'd1', label: '1. alapaine', type: 'number', unit: 'mmHg', w: 'ft', min: 30, max: 160 }, { k: 'p1', label: '1. syke', type: 'number', unit: '/min', w: 'ft', min: 25, max: 220 },
    { k: 's2', label: '2. yläpaine', type: 'number', unit: 'mmHg', w: 'ft', min: 50, max: 260 }, { k: 'd2', label: '2. alapaine', type: 'number', unit: 'mmHg', w: 'ft', min: 30, max: 160 }, { k: 'p2', label: '2. syke', type: 'number', unit: '/min', w: 'ft', min: 25, max: 220 },
    { k: 'arm', label: 'Käsi', type: 'radio', options: ['Vasen', 'Oikea'], w: 'fw' }, notesField],
  spo2: [tsField, { k: 'spo2', label: 'Happisaturaatio', type: 'number', unit: '%', w: 'fh', min: 50, max: 100, req: 1 }, { k: 'pulse', label: 'Syke', type: 'number', unit: '/min', w: 'fh', min: 25, max: 220 },
    { k: 'situation', label: 'Tilanne', type: 'radio', options: ['Levossa', 'Rasituksen jälkeen', 'Unen aikana'], w: 'fw' }, { k: 'o2', label: 'Lisähappi käytössä', type: 'check', w: 'fw' }, notesField],
  weight: [tsField, { k: 'kg', label: 'Paino', type: 'number', unit: 'kg', step: '0.1', w: 'fh', min: 1, max: 400, req: 1 }, notesField],
  temp: [tsField, { k: 'c', label: 'Lämpö', type: 'number', unit: '°C', step: '0.1', w: 'fh', min: 33, max: 43, req: 1 }, { k: 'method', label: 'Mittaustapa', type: 'radio', options: ['Korva', 'Otsa', 'Kainalo', 'Suu', 'Peräsuoli'], w: 'fw' }, { k: 'med', label: 'Kuumelääke', type: 'text', list: 'meds', w: 'fw' }, notesField],
  glucose: [tsField, { k: 'mmol', label: 'Verensokeri', type: 'number', unit: 'mmol/l', step: '0.1', w: 'fh', min: 1, max: 40, req: 1 }, { k: 'timing', label: 'Ajankohta', type: 'radio', options: ['Paasto', 'Ennen ateriaa', 'Aterian jälkeen', 'Iltapala tai yö'], w: 'fw' }, notesField],
  custom: [tsField, { k: 'name', label: 'Mitä mitattiin?', type: 'text', list: 'measures', ph: 'Esim. vyötärönympärys', w: 'fw', req: 1 }, { k: 'value', label: 'Arvo', type: 'text', w: 'fh', req: 1 }, { k: 'unit', label: 'Yksikkö', type: 'text', ph: 'Esim. cm', w: 'fh' }, notesField],
  med: [tsField, { k: 'name', label: 'Lääke', type: 'text', list: 'meds', w: 'fw', req: 1 }, { k: 'dose', label: 'Annos', type: 'text', ph: 'Esim. 1 tabletti tai 2 suihketta', w: 'fw' }, { k: 'reason', label: 'Syy', type: 'text', ph: 'Esim. päänsärky, säännöllinen lääke', w: 'fw' }, notesField],
  sleep: [{ k: 'bed', label: 'Nukahti', type: 'datetime', w: 'fw', noDefault: 1 }, { k: 'ts', label: 'Heräsi', type: 'datetime', w: 'fw' }, { k: 'hours', label: 'Unen määrä', type: 'number', unit: 'h', step: '0.5', w: 'fh', min: 0, max: 24, ph: 'Lasketaan ajoista' }, { k: 'wakings', label: 'Heräilyt', type: 'number', unit: 'kertaa', w: 'fh', min: 0, max: 30 },
    { k: 'quality', label: 'Unen laatu', type: 'radio', options: ['Hyvä', 'Kohtalainen', 'Huono'], w: 'fw' }, notesField],
  mood: [tsField, { k: 'mood', label: 'Mieliala', type: 'radio', options: [['5', '😄'], ['4', '🙂'], ['3', '😐'], ['2', '🙁'], ['1', '😢']], w: 'fw' },
    { k: 'energy', label: 'Vireys', type: 'radio', options: [['3', 'Pirteä'], ['2', 'Tavallinen'], ['1', 'Väsynyt']], w: 'fw' },
    { k: 'stress', label: 'Stressi', type: 'radio', options: [['1', 'Ei'], ['2', 'Vähän'], ['3', 'Paljon']], w: 'fw' },
    { k: 'drink', label: 'Juominen', type: 'radio', options: ['Vähän', 'Normaalisti', 'Paljon'], w: 'fw' },
    { k: 'screen', label: 'Ruutuaika', type: 'radio', options: ['alle 1 h', '1–2 h', '2–4 h', 'yli 4 h'], w: 'fw' },
    { k: 'exercise', label: 'Liikunta', type: 'radio', options: ['Ei', 'Vähän', 'Paljon'], w: 'fw' }, notesField],
  note: [tsField, { k: 'text', label: 'Muistiinpano', type: 'textarea', w: 'fw', req: 1 }],
};

// Johdetut arvot
const pefBest = d => { const v = [d.b1, d.b2, d.b3].map(num).filter(x => x != null); return v.length ? Math.max(...v) : null; };
const bpAvg = d => {
  const s = avg([num(d.s1), num(d.s2)]), di = avg([num(d.d1), num(d.d2)]), p = avg([num(d.p1), num(d.p2)]);
  return { s, d: di, p };
};
const FACE = ['😀', '😀', '🙂', '🙂', '😐', '😐', '😕', '😕', '😣', '😣', '😭'];
const painColor = v => {
  if (v == null || v === '') return 'transparent';
  const t = Math.max(0, Math.min(10, +v)) / 10;
  const stops = [[76, 175, 80], [255, 213, 79], [244, 120, 54], [211, 47, 47]];
  const p = t * 3, i = Math.min(2, Math.floor(p)), f = p - i;
  const c = stops[i].map((x, j) => Math.round(x + (stops[i + 1][j] - x) * f));
  return `rgb(${c.join(',')})`;
};

function entrySummary(e) {
  const d = e.data || {};
  switch (e.type) {
    case 'headache': {
      const parts = [`kipu ${d.intensity ?? '?'}/10`];
      if (d.duration) parts.push(durLabel(d.duration));
      if (d.med) parts.push(d.med + (d.medHelped ? ` (${d.medHelped.toLowerCase()})` : ''));
      return parts.join(', ');
    }
    case 'symptom': return [d.what, d.intensity != null && d.intensity !== '' ? `${d.intensity}/10` : '', d.duration].filter(Boolean).join(', ');
    case 'pef': return `${[d.b1, d.b2, d.b3].filter(x => x !== '' && x != null).join(' / ')} l/min, paras ${pefBest(d) ?? '–'}${d.post ? ', lääkkeen jälkeen' : ''}`;
    case 'bp': { const a = bpAvg(d); return `${fmtN(a.s)}/${fmtN(a.d)} mmHg${a.p != null ? `, syke ${fmtN(a.p)}` : ''} (ka.)`; }
    case 'spo2': return `${d.spo2} %${d.pulse ? `, syke ${d.pulse}` : ''}${d.situation ? `, ${d.situation.toLowerCase()}` : ''}`;
    case 'weight': return `${fmtN(num(d.kg), 1)} kg`;
    case 'temp': return `${fmtN(num(d.c), 1)} °C${d.method ? ` (${d.method.toLowerCase()})` : ''}`;
    case 'glucose': return `${fmtN(num(d.mmol), 1)} mmol/l${d.timing ? `, ${d.timing.toLowerCase()}` : ''}`;
    case 'custom': return `${d.name}: ${d.value} ${d.unit || ''}`;
    case 'med': return [d.name, d.dose, d.reason].filter(Boolean).join(', ');
    case 'sleep': return `${fmtHM(num(d.hours))}${d.bed ? ` (klo ${fmtTime(d.bed)}–)` : ''}${d.quality ? `, ${d.quality.toLowerCase()}` : ''}`;
    case 'mood': return ['mieliala ' + (FORMS.mood[1].options.find(o => o[0] === d.mood) || ['', '–'])[1], d.stress === '3' ? 'paljon stressiä' : ''].filter(Boolean).join(', ');
    case 'note': return String(d.text || '').slice(0, 80);
  }
  return '';
}

// ---------- lomakkeet ----------
const optPairs = o => (typeof o === 'function' ? o() : o).map(x => Array.isArray(x) ? x : [x, x]);
function renderField(f, data) {
  const v = data[f.k];
  const lab = `<label class="f" for="f_${f.k}">${esc(f.label)}${f.unit ? ` <span class="unit">(${esc(f.unit)})</span>` : ''}</label>`;
  let inner = '';
  switch (f.type) {
    case 'datetime': inner = `<input id="f_${f.k}" type="datetime-local" data-k="${f.k}" value="${esc(v || (f.noDefault ? '' : localISO()))}">`; break;
    case 'number': inner = `<input id="f_${f.k}" type="text" inputmode="decimal" data-k="${f.k}" value="${esc(v ?? '')}" ${f.ph ? `placeholder="${esc(f.ph)}"` : ''}>`; break;
    case 'text': inner = `<input id="f_${f.k}" type="text" data-k="${f.k}" value="${esc(v ?? '')}" ${f.list ? `list="dl_${f.list}"` : ''} ${f.ph ? `placeholder="${esc(f.ph)}"` : ''} autocomplete="off">`; break;
    case 'textarea': inner = `<textarea id="f_${f.k}" data-k="${f.k}" ${f.ph ? `placeholder="${esc(f.ph)}"` : ''}>${esc(v ?? '')}</textarea>`; break;
    case 'check': return `<div class="${f.w}"><label class="f"><input type="checkbox" data-k="${f.k}" ${v ? 'checked' : ''}> ${esc(f.label)}</label></div>`;
    case 'radio': case 'chips': {
      const sel = f.type === 'chips' ? (v || []) : [v];
      inner = `<div class="chips" data-k="${f.k}" data-mode="${f.type}">` +
        optPairs(f.options).map(([val, txt]) => `<button type="button" class="chip" data-v="${esc(val)}" aria-pressed="${sel.includes(String(val))}">${esc(txt)}</button>`).join('') +
        (f.addOwn ? `<button type="button" class="chip add" data-add="${f.addOwn}">+ Oma</button>` : '') + `</div>`;
      break;
    }
    case 'face': {
      inner = `<div class="faces" data-k="${f.k}">` + Array.from({ length: 11 }, (_, i) =>
        `<button type="button" data-v="${i}" aria-pressed="${String(v) === String(i)}" style="background:${painColor(i)}" aria-label="${i}"><span class="fc">${FACE[i]}</span>${i}</button>`).join('') +
        `</div><div class="facelegend"><span>Ei kipua</span><span>Pahin mahdollinen</span></div>`;
      break;
    }
  }
  return `<div class="${f.w || 'fw'}">${lab}${inner}</div>`;
}
function datalists() {
  const prevMeds = state.entries.flatMap(e => [e.data?.med, e.type === 'med' ? e.data?.name : null]).filter(Boolean);
  const meds = [...new Set([...MED_DEFAULTS, ...state.custom.meds, ...prevMeds])];
  const measures = [...new Set(state.entries.filter(e => e.type === 'custom').map(e => e.data.name))];
  return `<datalist id="dl_meds">${meds.map(m => `<option value="${esc(m)}">`).join('')}</datalist>
    <datalist id="dl_measures">${measures.map(m => `<option value="${esc(m)}">`).join('')}</datalist>`;
}
function bindFormUI(root) {
  root.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    const box = b.parentElement;
    if (b.dataset.add) {
      const name = prompt('Lisää oma vaihtoehto:'); if (!name || !name.trim()) return;
      const n = name.trim();
      if (!state.custom[b.dataset.add].includes(n)) { state.custom[b.dataset.add].push(n); save(); }
      const c = document.createElement('button'); c.type = 'button'; c.className = 'chip'; c.dataset.v = n; c.textContent = n; c.setAttribute('aria-pressed', 'true');
      box.insertBefore(c, b); return;
    }
    if (box.classList.contains('faces') || box.dataset.mode === 'radio') {
      const was = b.getAttribute('aria-pressed') === 'true';
      $$('button', box).forEach(x => x.setAttribute('aria-pressed', 'false'));
      if (!was) b.setAttribute('aria-pressed', 'true');
    } else if (box.dataset.mode === 'chips' && b.dataset.v != null) {
      b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
    }
  });
}
function readForm(spec, root) {
  const out = {};
  for (const f of spec) {
    if (f.type === 'chips') out[f.k] = $$(`[data-k="${f.k}"] [aria-pressed=true]`, root).map(b => b.dataset.v);
    else if (f.type === 'radio' || f.type === 'face') { const b = $(`[data-k="${f.k}"] [aria-pressed=true]`, root); out[f.k] = b ? (f.type === 'face' ? +b.dataset.v : b.dataset.v) : null; }
    else if (f.type === 'check') out[f.k] = $(`[data-k="${f.k}"]`, root).checked;
    else out[f.k] = $(`[data-k="${f.k}"]`, root).value.trim();
  }
  return out;
}
function validate(type, spec, d) {
  for (const f of spec) {
    if (f.req && (d[f.k] === '' || d[f.k] == null)) return `Täytä kenttä: ${f.label}`;
    if (f.type === 'number' && d[f.k] !== '') {
      const n = num(d[f.k]);
      if (n == null) return `${f.label}: anna luku`;
      if ((f.min != null && n < f.min) || (f.max != null && n > f.max)) return `${f.label}: tarkista arvo (${f.min}–${f.max})`;
    }
  }
  if (!d.ts) return 'Anna aika';
  if (type === 'headache' && (d.intensity == null)) return 'Valitse kivun voimakkuus';
  if (type === 'pef' && pefBest(d) == null) return 'Anna vähintään yksi puhallus';
  if (type === 'bp' && (num(d.s1) == null || num(d.d1) == null)) return 'Anna vähintään ensimmäinen mittaus (ylä- ja alapaine)';
  if (type === 'sleep') {
    if (d.bed && d.bed >= d.ts) return 'Nukahtamisen pitää olla ennen heräämistä';
    if (!d.bed && num(d.hours) == null) return 'Anna nukahtamisaika tai unen määrä';
  }
  return null;
}

// ---------- vapaan tekstin tulkinta (päänsärky) ----------
const NUMWORDS = { nolla: 0, yksi: 1, yhden: 1, kaksi: 2, kahden: 2, kolme: 3, kolmen: 3, neljä: 4, neljän: 4, viisi: 5, viiden: 5, kuusi: 6, kuuden: 6, seitsemän: 7, kahdeksan: 8, yhdeksän: 9, kymmenen: 10 };
function parseHeadacheText(raw, now = new Date()) {
  let t = ' ' + raw.toLowerCase().replace(/\s+/g, ' ') + ' ';
  t = t.replace(/(?<![a-zåäö])(nolla|yksi|yhden|kaksi|kahden|kolme|kolmen|neljä|neljän|viisi|viiden|kuusi|kuuden|seitsemän|kahdeksan|yhdeksän|kymmenen)(?![a-zåäö])/g, w => NUMWORDS[w]);
  const d = {}; const got = [];
  const has = re => re.test(t);
  // päivä
  let day = startOfDay(now);
  const dm = t.match(/(\d{1,2})\.(\d{1,2})\.(?!\d)/);
  if (has(/toissa ?päivänä/)) day = addDays(day, -2);
  else if (has(/eilen|eilis/)) day = addDays(day, -1);
  else if (dm) { const c = new Date(now.getFullYear(), +dm[2] - 1, +dm[1]); if (c <= now) day = c; else day = new Date(now.getFullYear() - 1, +dm[2] - 1, +dm[1]); }
  // kellonaika
  let hh = null, mm = 0;
  const km = t.match(/(?:klo|kello) ?(\d{1,2})(?:[.:](\d{2}))?/);
  if (km) { hh = +km[1]; mm = +(km[2] || 0); }
  else if (has(/aamupäiv/)) hh = 10; else if (has(/iltapäiv/)) hh = 14; else if (has(/aamulla|herätessä/)) hh = 7;
  else if (has(/illalla|iltaisin/)) hh = 19; else if (has(/yöllä/)) hh = 2; else if (has(/koulussa|päivällä/)) hh = 12;
  if (hh != null && hh < 24) { got.push('aika'); } else { hh = day.getTime() === startOfDay(now).getTime() ? now.getHours() : 12; mm = hh === now.getHours() ? now.getMinutes() : 0; }
  if (dm || has(/eilen|eilis|toissa ?päivänä/) || km) got.includes('aika') || got.push('päivä');
  d.ts = localISO(new Date(day.getFullYear(), day.getMonth(), day.getDate(), hh, mm));
  // voimakkuus
  let im = t.match(/(?:kipu|kipua|voimakkuus|kivun voimakkuus|asteikolla|särky)[^0-9]{0,15}(\d{1,2})(?![0-9.:,]*\s?(?:mg|min|h|tun))/) || t.match(/(\d{1,2}) ?\/ ?10/);
  if (im && +im[1] <= 10) { d.intensity = +im[1]; got.push('voimakkuus'); }
  else if (has(/todella kova|tosi kova|hirveä|kauhea/)) { d.intensity = 8; got.push('voimakkuus (arvio)'); }
  else if (has(/kova/)) { d.intensity = 7; got.push('voimakkuus (arvio)'); }
  else if (has(/lievä|pieni|vähän päätä/)) { d.intensity = 2; got.push('voimakkuus (arvio)'); }
  // kesto
  let mins = null;
  const du = t.match(/(?:kesti|kestänyt|jatkui|noin|n\.)\s*(?:noin |n\. |vain |melkein |lähes )?(\d+(?:[.,]\d+)?|puoli|puolitoista)?\s*(tunnin|tuntia|tunti|h|min|minuuttia|minuutin|minsaa)/) || t.match(/(\d+(?:[.,]\d+)?|puoli|puolitoista)\s*(tunnin|tuntia|tunti|minuuttia|minuutin|min)(?![a-zåäö])/);
  if (du) {
    let n = du[1] === 'puoli' ? 0.5 : du[1] === 'puolitoista' ? 1.5 : du[1] ? parseFloat(du[1].replace(',', '.')) : 1;
    mins = /min/.test(du[2]) ? n : n * 60;
  } else if (has(/koko päivän|koko illan/)) mins = 480;
  else if (has(/jatkuu|vieläkin|yhä/)) mins = -1;
  if (mins != null) {
    d.duration = mins === -1 ? '-1' : mins < 30 ? '15' : mins < 60 ? '45' : mins <= 120 ? '90' : mins <= 240 ? '180' : mins <= 720 ? '480' : '900';
    got.push('kesto');
  }
  const pick = (map) => Object.entries(map).filter(([, re]) => re.test(t)).map(([k]) => k);
  d.location = pick({ 'Otsa': /otsa/, 'Ohimot': /ohimo/, 'Takaraivo': /takaraivo|takaosa/, 'Päälaki': /päälae|päälaki/, 'Koko pää': /koko pää/, 'Toinen puoli': /toinen puoli|toisella puolella|vasen puoli|oikea puoli|vasemmalla|oikealla puolella/, 'Silmän takana': /silmi?en takana|silmän takana/, 'Niska': /niska/ });
  if (d.location.length) got.push('paikka');
  const q = pick({ 'Sykkivä': /sykki|jyskyt|tykyt/, 'Puristava': /purista|vanne|painava/, 'Pistävä': /pistä|vihlo/, 'Jomottava': /jomo|jomott/ });
  if (q.length) { d.quality = q[0]; got.push('laatu'); }
  d.symptoms = pick({ 'Pahoinvointi': /pahoinvoi|pahaa oloa|oksettaa|huono olo/, 'Oksentelu': /oksens|oksent/, 'Valonarkuus': /valo ?(arka|herk|häirits|sattui)|valonarkuus/, 'Ääniherkkyys': /ääni ?(arka|herk)|äänet häirits|melu häirits/, 'Huimaus': /huima/, 'Näköhäiriöt': /näkö|sumeni|välkky/, 'Väsymys': /väsy/, 'Vatsakipu': /vatsa/ });
  if (d.symptoms.length) got.push('oireet');
  const trigMap = { 'Stressi tai jännitys': /stress|jännit|koe |kokee|esitelmä/, 'Huono tai lyhyt uni': /huono(sti)? (uni|yö|nukkui)|nukkui huonosti|valvo|lyhyet yöunet|vähän unta|nukkui vähän/, 'Liian vähän juomista': /juonut (liian |tosi |todella )?vähän|joi (liian |tosi |todella )?vähän|ei juonut|jano/, 'Nälkä tai väliin jäänyt ateria': /nälkä|ei syönyt|jäi syömättä|söi huonosti|väliin.{0,10}(ruoka|lounas|aamupala)/, 'Ruutuaika': /ruutu|pelasi|pelaa|puhelin|tabletti|tietokone|kone(ella|en)|tv|telkkari|youtube/, 'Hajut': /haju|tuoksu|parfyymi/, 'Riita tai ikävä sanominen': /riita|riidel|kiusa|ikävä|ilkeä|loukka|haukku/, 'Kova melu': /meteli|kova melu|metelöi/, 'Liikunta': /liikun|treeni|urheil|jalkapallo|jääkiekko|juoksi|harjoitukset/, 'Kirkas valo': /aurinko|kirkas valo|häikäis/, 'Sairastuminen': /flunssa|nuha|kuume|sairas|räkä|yskä/ };
  for (const c of state.custom.triggers) trigMap[c] = new RegExp(c.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  d.triggers = pick(trigMap);
  if (d.triggers.length) got.push('laukaisijat');
  const medMap = { 'Ibuprofeeni (Burana)': /burana|ibupro|ibusal|ibumax|ibux|ibu /, 'Parasetamoli (Panadol)': /panadol|paraset|para-tabs|paratabs|pamol|parasetamol/ };
  for (const m of [...state.custom.meds]) medMap[m] = new RegExp(m.toLowerCase().split(' ')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const meds = pick(medMap);
  if (meds.length) { d.med = meds[0]; got.push('lääke'); }
  const dose = t.match(/(\d+)\s?mg/); if (dose) { d.dose = dose[1] + ' mg'; got.push('annos'); }
  if (has(/ei auttanut|ei apua|ei tehonnut|ei mitään apua/)) d.medHelped = 'Ei auttanut';
  else if (has(/auttoi (vähän|hieman|vähäsen|vain vähän|jonkin verran)|vähän apua/)) d.medHelped = 'Auttoi vähän';
  else if (has(/auttoi|helpotti|meni ohi lääkkeellä/)) d.medHelped = 'Auttoi';
  if (d.medHelped) got.push('lääkkeen teho');
  if (has(/pois koulusta|jäi kotiin|haettiin koulusta|lähti kotiin|pois töistä/)) d.impact = 'Jäi pois koulusta tai töistä';
  else if (has(/lopett|joutui lepäämään|meni makaamaan|meni nukkumaan|meni lepäämään|keskeyt/)) d.impact = 'Joutui lopettamaan tekemisen';
  else if (has(/haittasi vähän|pystyi jatkamaan/)) d.impact = 'Haittasi vähän';
  if (d.impact) got.push('vaikutus');
  d.notes = raw.trim();
  return { data: d, got };
}

// ---------- seurantajaksot ja muistutukset ----------
const PLAN_TEMPLATES = [
  { id: 'pef', type: 'pef', title: 'PEF-seuranta', days: 14, times: ['08:00', '20:00'], interval: 1,
    desc: 'Kaksi viikkoa aamuin ja illoin kolme puhallusta. Jos lääkäri on niin ohjeistanut, uusi sarja noin 15 minuuttia avaavan lääkkeen jälkeen.' },
  { id: 'bp', type: 'bp', title: 'Kotiverenpaineen mittausviikko', days: 7, times: ['07:30', '20:00'], interval: 1,
    desc: 'Viikon ajan aamuin ja illoin kaksi mittausta noin minuutin välein, istuen viiden minuutin levon jälkeen.' },
  { id: 'spo2', type: 'spo2', title: 'Happisaturaation seuranta', days: 7, times: ['08:00', '20:00'], interval: 1, desc: 'Mittaus levossa aamuin ja illoin.' },
  { id: 'weight', type: 'weight', title: 'Painonseuranta', days: 84, times: ['07:00'], interval: 7, desc: 'Kerran viikossa samaan aikaan aamulla.' },
  { id: 'headache', type: 'mood', title: 'Iltamerkintä (päiväkirja)', days: 30, times: ['19:30'], interval: 1, desc: 'Päivittäinen muistutus merkitä päivän vointi ja mahdollinen päänsärky.' },
  { id: 'med', type: 'med', title: 'Lääkemuistutus', days: 30, times: ['08:00'], interval: 1, desc: 'Muistutus ottaa lääke ja kuitata se otetuksi.' },
  { id: 'own', type: 'custom', title: 'Oma seuranta', days: 14, times: ['08:00'], interval: 1, desc: 'Valitse itse mittaus, ajat ja kesto.' },
];
function planSlots(plan, day) {
  const diff = daysBetween(parseLocal(plan.start), day);
  if (diff < 0 || diff >= plan.days || diff % (plan.interval || 1) !== 0) return [];
  return plan.times;
}
function planActive(plan, day = new Date()) { const diff = daysBetween(parseLocal(plan.start), day); return diff >= 0 && diff < plan.days; }
function slotStatus(plan, day) {
  const dk = dayKey(day);
  const cand = state.entries.filter(e => e.personId === plan.personId && e.type === plan.type && e.ts.slice(0, 10) === dk &&
    (plan.type !== 'med' || !plan.medName || String(e.data.name || '').toLowerCase().includes(plan.medName.toLowerCase())) &&
    (plan.type !== 'custom' || !plan.measure || e.data.name === plan.measure) && !(plan.type === 'pef' && e.data.post));
  const used = new Set();
  return planSlots(plan, day).map(time => {
    const sm = +time.slice(0, 2) * 60 + +time.slice(3, 5);
    let best = null, bd = 1e9;
    for (const e of cand) { if (used.has(e.id)) continue; const dd = Math.abs(minutesOf(e.ts) - sm); if (dd <= 180 && dd < bd) { bd = dd; best = e; } }
    if (best) used.add(best.id);
    return { time, entry: best };
  });
}
function planLabel(p) { return p.type === 'med' && p.medName ? `${p.title}: ${p.medName}` : p.type === 'custom' && p.measure ? `${p.title}: ${p.measure}` : p.title; }
const icsEsc = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
function icsFold(line) { const out = []; let s = line; while (s.length > 72) { out.push(s.slice(0, 72)); s = ' ' + s.slice(72); } out.push(s); return out.join('\r\n'); }
function planICS(plan) {
  const p = person(plan.personId);
  const base = location.href.split('#')[0];
  const now = new Date(); const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const count = Math.ceil(plan.days / (plan.interval || 1));
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NeoNota//FI', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  plan.times.forEach((time, i) => {
    const [y, m, d] = plan.start.split('-');
    const slotName = plan.times.length === 2 ? (i === 0 ? 'aamu' : 'ilta') : time.replace(':', '.');
    const title = `${TYPES[plan.type].ic} ${planLabel(plan)} ${slotName}${p ? ' – ' + p.name : ''}`;
    const url = `${base}#/uusi/${plan.type}?plan=${plan.id}`;
    const desc = `${plan.desc || ''}\nKirjaa NeoNotaan: ${url}`;
    lines.push('BEGIN:VEVENT', `UID:${plan.id}-${i}@neonota`, `DTSTAMP:${stamp}`, `DTSTART:${y}${m}${d}T${time.replace(':', '')}00`, 'DURATION:PT10M',
      `RRULE:FREQ=DAILY;INTERVAL=${plan.interval || 1};COUNT=${count}`, `SUMMARY:${icsEsc(title)}`, `DESCRIPTION:${icsEsc(desc)}`, `URL:${url}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(title)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}

// ---------- reititys ----------
const app = () => $('#app');
function setTitle(t) { $('#title').textContent = t; document.title = t === 'NeoNota' ? t : `${t} – NeoNota`; }
function renderPersonSel() {
  const sel = $('#personSel');
  sel.innerHTML = state.people.map(p => `<option value="${p.id}" ${p.id === activePerson()?.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('') + `<option value="__new">+ Lisää henkilö</option>`;
  sel.classList.toggle('hide', !state.people.length);
}
$('#personSel').addEventListener('change', e => {
  if (e.target.value === '__new') { const n = addPersonPrompt(); if (!n) renderPersonSel(); route(); return; }
  state.activePerson = e.target.value; save(); route();
});
function addPersonPrompt() {
  const name = prompt('Henkilön nimi tai lempinimi:'); if (!name || !name.trim()) return null;
  const p = { id: uid(), name: name.trim(), color: COLORS[state.people.length % COLORS.length] };
  state.people.push(p); state.activePerson = p.id; save(); renderPersonSel(); return p;
}
function route() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = h.split('?'); const q = new URLSearchParams(qs || '');
  const parts = path.split('/').filter(Boolean);
  renderPersonSel();
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.r === (parts[0] || 'koti') || (a.dataset.r === 'uusi' && parts[0] === 'seuranta' && false)));
  window.scrollTo(0, 0);
  if (!state.people.length) return viewWelcome();
  switch (parts[0]) {
    case 'uusi': return parts[1] ? viewForm(parts[1], q) : viewNew();
    case 'historia': return viewHistory(q);
    case 'seuranta': return parts[1] === 'uusi' ? viewPlanForm(q) : viewPlans(q);
    case 'raportti': return viewReport(q);
    case 'asetukset': return parts[1] === 'tuonti' ? viewImport() : viewSettings(q);
    default: return viewHome();
  }
}
window.addEventListener('hashchange', route);

// ---------- näkymät ----------
function viewWelcome() {
  setTitle('NeoNota');
  app().innerHTML = `
    <div class="card"><h2 style="margin-top:4px">Tervetuloa NeoNotaan</h2>
    <p>NeoNota on perheen oma terveyspäiväkirja: päänsäryt ja muut oireet, mittaukset kuten PEF, verenpaine, happisaturaatio ja paino, lääkkeet sekä raportti lääkärille.</p>
    <p class="muted small">Kaikki tiedot tallentuvat vain tähän laitteeseen. Mitään ei lähetetä minnekään.</p>
    <label class="f" for="pname">Kenen tietoja kirjataan ensin?</label>
    <input id="pname" placeholder="Nimi tai lempinimi" autocomplete="off">
    <p style="margin-top:14px"><button class="btn primary block" id="pgo">Aloita</button></p>
    <p class="small muted">Lisää perheenjäseniä voi myöhemmin yläreunan valikosta.</p></div>
    <div class="card"><p class="small">Haluatko ensin katsoa, miltä sovellus näyttää? <button class="btn small" id="demo">Lisää esimerkkidata</button></p></div>`;
  $('#pgo').onclick = () => {
    const n = $('#pname').value.trim(); if (!n) return $('#pname').focus();
    const p = { id: uid(), name: n, color: COLORS[0] }; state.people.push(p); state.activePerson = p.id; save(); location.hash = '#/'; route();
  };
  $('#demo').onclick = () => { addSampleData(); location.hash = '#/'; route(); };
}

function todaySlots(p) {
  const today = new Date();
  return state.plans.filter(pl => pl.personId === p.id && planActive(pl, today)).flatMap(pl => slotStatus(pl, today).map(s => ({ ...s, plan: pl })))
    .sort((a, b) => a.time.localeCompare(b.time));
}
function viewHome() {
  const p = activePerson(); setTitle('NeoNota');
  const slots = todaySlots(p);
  const recent = state.entries.filter(e => e.personId === p.id).sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, 6);
  const needBackup = state.entries.length > 5 && (!state.lastBackup || daysBetween(parseLocal(state.lastBackup), new Date()) > 30);
  const tiles = tilesOf(p);
  const [first, ...quick] = tiles;
  const bigLabel = first === 'headache' ? 'Merkitse päänsärky' : `Kirjaa: ${TYPES[first]?.label || ''}`;
  const sleeping = (state.sleeping || {})[p.id];
  const showSleep = tiles.includes('sleep');
  app().innerHTML = `
    ${needBackup ? `<div class="notice">Varmuuskopiota ei ole otettu ${state.lastBackup ? 'kuukauteen' : 'vielä'}. <a href="#/asetukset">Ota varmuuskopio</a></div>` : ''}
    ${first && first !== 'sleep' ? `<a class="btn primary big block" href="#/uusi/${first}">${TYPES[first].ic} ${esc(bigLabel)}</a>` : ''}
    ${showSleep ? `<div class="card sleepbox">${sleeping
      ? `<div class="row"><div style="flex:1"><b>😴 Nukkuu</b><div class="small muted">Nukahti ${fmtDay(sleeping)} klo ${fmtTime(sleeping)} · ${fmtHM(sleepHours(sleeping, localISO()))} sitten</div></div>
         <button class="btn primary" id="wake">🌅 Heräsi nyt</button></div><p class="small" style="margin:6px 0 0"><a href="javascript:void 0" id="sleepcancel">Peru nukahtaminen</a></p>`
      : `<div class="row"><div style="flex:1"><b>Uni</b><div class="small muted">${lastSleepTxt(p)}</div></div><button class="btn" id="sleepnow">🌙 Nukahti nyt</button></div>`}</div>` : ''}
    <h2 class="row" style="justify-content:space-between">Kirjaa (${esc(p.name)}) <a class="small" style="font-weight:400" href="#/asetukset?osio=pikavalinnat">Muokkaa järjestystä</a></h2>
    <div class="grid">${quick.map(t => `<a class="tile" href="#/uusi/${t}"><span class="ic">${TYPES[t].ic}</span>${TYPES[t].label}</a>`).join('')}</div>
    <p class="small"><a href="#/uusi">Kaikki kirjaustyypit</a></p>
    <h2>Tänään</h2>
    <div class="card">${slots.length ? slots.map(s => `
      <div class="slot"><span>${TYPES[s.plan.type].ic}</span><div class="st"><div class="t">${s.time.replace(':', '.')} ${esc(planLabel(s.plan))}</div>
      ${s.entry ? `<div class="small ok">✓ Kirjattu ${fmtTime(s.entry.ts)}: ${esc(entrySummary(s.entry))}</div>` : ''}</div>
      ${s.entry ? '' : `<a class="btn small primary" href="#/uusi/${s.plan.type}?plan=${s.plan.id}">Kirjaa</a>`}</div>`).join('')
      : `<p class="muted small" style="margin:0">Ei käynnissä olevia seurantoja. <a href="#/seuranta">Aloita seuranta</a>, esim. PEF tai kotiverenpaine, niin saat muistutukset kalenteriin.</p>`}
      ${slots.length ? `<p class="small" style="margin-bottom:0"><a href="#/seuranta">Seurannat ja muistutukset</a></p>` : ''}</div>
    <h2>Viimeisimmät</h2>
    <div class="card list">${recent.length ? recent.map(itemHTML).join('') : '<p class="muted small" style="margin:0">Ei vielä merkintöjä.</p>'}</div>`;
  bindItems();
  if ($('#sleepnow')) $('#sleepnow').onclick = () => {
    state.sleeping = state.sleeping || {}; state.sleeping[p.id] = localISO(); save(); toast(`Hyvää yötä! Nukahtaminen kirjattu klo ${fmtTime(localISO())}`); route();
  };
  if ($('#wake')) $('#wake').onclick = () => {
    const bed = state.sleeping[p.id], wake = localISO();
    if (bed >= wake) { toast('Nukahtamisesta ei ole kulunut minuuttiakaan'); return; }
    const e = { id: uid(), personId: p.id, type: 'sleep', ts: wake, data: { bed, hours: String(sleepHours(bed, wake)), wakings: '', quality: null, notes: '' }, createdAt: wake };
    state.entries.push(e); delete state.sleeping[p.id]; save();
    toast(`Huomenta! Unta ${fmtHM(num(e.data.hours))}. Voit lisätä unen laadun.`, 3500);
    location.hash = `#/uusi/sleep?edit=${e.id}`;
  };
  if ($('#sleepcancel')) $('#sleepcancel').onclick = () => { if (!confirm('Perutaanko nukahtamisen kirjaus?')) return; delete state.sleeping[p.id]; save(); route(); };
}
function lastSleepTxt(p) {
  const e = state.entries.filter(x => x.personId === p.id && x.type === 'sleep').sort((a, b) => b.ts.localeCompare(a.ts))[0];
  return e ? `Viimeksi ${fmtDay(e.ts)}: ${esc(entrySummary(e))}` : 'Paina nappia nukkumaan mennessä ja herätessä, niin uni lasketaan itse.';
}
function itemHTML(e) {
  return `<div class="item" data-id="${e.id}" data-type="${e.type}"><span class="ic">${TYPES[e.type]?.ic || '•'}</span><div><div class="t">${TYPES[e.type]?.label || e.type} <span class="muted small">${fmtDay(e.ts)} klo ${fmtTime(e.ts)}</span></div><div class="small muted">${esc(entrySummary(e))}</div></div></div>`;
}
function bindItems() { $$('.item[data-id]').forEach(el => el.onclick = () => { location.hash = `#/uusi/${el.dataset.type}?edit=${el.dataset.id}`; }); }

function viewNew() {
  setTitle('Uusi merkintä');
  const mine = tilesOf(activePerson());
  const rest = t => t.filter(x => !mine.includes(x));
  const groups = [[`Omat (${activePerson().name})`, mine], ['Oireet', rest(['headache', 'symptom'])], ['Mittaukset', rest(['pef', 'bp', 'spo2', 'weight', 'temp', 'glucose', 'custom'])], ['Muut', rest(['med', 'sleep', 'mood', 'note'])]].filter(g => g[1].length);
  app().innerHTML = groups.map(([g, ts]) => `<h2>${g}</h2><div class="grid">${ts.map(t => `<a class="tile" href="#/uusi/${t}"><span class="ic">${TYPES[t].ic}</span>${TYPES[t].label}</a>`).join('')}</div>`).join('') +
    `<h2>Säännöllinen seuranta</h2><a class="btn block" href="#/seuranta">⏰ Seurannat ja muistutukset</a>`;
}

function viewForm(type, q) {
  const spec = FORMS[type]; if (!spec) { location.hash = '#/uusi'; return; }
  const editing = q.get('edit') ? state.entries.find(e => e.id === q.get('edit')) : null;
  const plan = q.get('plan') ? state.plans.find(x => x.id === q.get('plan')) : null;
  if (plan && plan.personId !== state.activePerson && person(plan.personId)) { state.activePerson = plan.personId; save(); renderPersonSel(); }
  const p = editing ? person(editing.personId) : activePerson();
  let data = editing ? { ...editing.data, ts: editing.ts } : {};
  if (!editing) {
    const h = new Date().getHours();
    if (spec.some(f => f.k === 'timing') && (type === 'pef' || type === 'bp')) data.timing = h < 13 ? 'Aamu' : 'Ilta';
    if (plan && type === 'med' && plan.medName) data.name = plan.medName;
    if (plan && type === 'custom' && plan.measure) data.name = plan.measure;
    if (type === 'custom' && q.get('name')) data.name = q.get('name');
    const last = state.entries.filter(e => e.personId === p.id && e.type === type).sort((a, b) => b.ts.localeCompare(a.ts))[0];
    if (last && type === 'bp' && last.data.arm) data.arm = last.data.arm;
    if (last && type === 'custom' && !data.name) { data.name = last.data.name; data.unit = last.data.unit; }
    if (last && type === 'custom' && data.name === last.data.name) data.unit = last.data.unit;
    if (last && type === 'med' && plan && plan.medName && last.data.name === plan.medName) data.dose = last.data.dose;
  }
  setTitle(TYPES[type].label);
  const sr = window.SpeechRecognition || window.webkitSpeechRecognition;
  app().innerHTML = `
    <p class="muted small">${editing ? 'Muokataan merkintää' : 'Uusi merkintä'}: <b>${esc(p.name)}</b>${plan ? ` · ${esc(planLabel(plan))}` : ''}</p>
    ${type === 'headache' && !editing ? `<div class="card"><label class="f" for="free" style="margin-top:0">🎙️ Kerro omin sanoin</label>
      <textarea id="free" placeholder="Esim. Eilen päänsärky alkoi koulussa klo 12.30, kipu 6, kesti kaksi tuntia, otsassa. Oli juonut vähän. Burana 200 mg auttoi vähän."></textarea>
      <div class="row" style="margin-top:8px">${sr ? '<button class="btn" id="mic" type="button">🎤 Sanele</button>' : ''}<button class="btn primary" id="parse" type="button">Täytä lomake tekstistä</button></div>
      <p class="small muted">Sanele puhelimen näppäimistön mikrofonilla tai kirjoita. Tarkista lomake ennen tallennusta.</p><div class="parsed" id="parsed"></div></div>` : ''}
    ${type === 'pef' ? '<p class="small muted">Puhalla kolme kertaa ja kirjaa jokainen tulos. Raporttiin lasketaan paras.</p>' : ''}
    ${type === 'bp' ? '<p class="small muted">Mittaa istuen viiden minuutin levon jälkeen. Toinen mittaus noin minuutin päästä.</p>' : ''}
    <form id="frm" class="fields" autocomplete="off">${spec.map(f => renderField(f, data)).join('')}</form>
    ${datalists()}
    <p class="row" style="margin-top:18px"><button class="btn primary" id="save" style="flex:1">Tallenna</button>
    ${editing ? '<button class="btn danger" id="del">Poista</button>' : ''}<a class="btn" href="javascript:history.back()">Peruuta</a></p>`;
  const frm = $('#frm'); bindFormUI(frm);
  if (type === 'sleep') {
    const upd = () => { const b = $('[data-k="bed"]', frm).value, w = $('[data-k="ts"]', frm).value; if (b && w && b < w) $('[data-k="hours"]', frm).value = fmtN(sleepHours(b, w), 2); };
    frm.addEventListener('change', ev => { if (ev.target.dataset.k === 'bed' || ev.target.dataset.k === 'ts') upd(); });
  }
  const medBox = $('[data-k="medHelped"]', frm)?.parentElement;
  const syncMed = () => { if (medBox) medBox.classList.toggle('hide', !$('[data-k="med"]', frm).value.trim()); };
  if (medBox) { syncMed(); $('[data-k="med"]', frm).addEventListener('input', syncMed); }
  if ($('#parse')) {
    $('#parse').onclick = () => {
      const txt = $('#free').value.trim(); if (!txt) return $('#free').focus();
      const { data: pd, got } = parseHeadacheText(txt);
      frm.innerHTML = spec.map(f => renderField(f, { ...readForm(spec, frm), ...Object.fromEntries(Object.entries(pd).filter(([k, v]) => v != null && !(Array.isArray(v) && !v.length))) })).join('');
      syncMed();
      $('#parsed').innerHTML = got.length ? `Tunnistettiin: ${esc(got.join(', '))}. Tarkista ja täydennä alla.` : 'En tunnistanut tekstistä tietoja. Teksti tallentuu lisätietoihin.';
      $('[data-k="med"]', frm)?.addEventListener('input', syncMed);
    };
  }
  if ($('#mic')) {
    let rec = null;
    $('#mic').onclick = () => {
      if (rec) { rec.stop(); return; }
      rec = new sr(); rec.lang = 'fi-FI'; rec.interimResults = false; rec.continuous = true;
      const before = $('#free').value;
      let finalTxt = '';
      rec.onresult = ev => { for (let i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) finalTxt += ev.results[i][0].transcript + ' '; $('#free').value = (before ? before + ' ' : '') + finalTxt.trim(); };
      rec.onend = () => { rec = null; $('#mic').textContent = '🎤 Sanele'; };
      rec.onerror = e => { toast('Sanelu ei onnistunut: ' + e.error + '. Käytä näppäimistön mikrofonia.'); };
      rec.start(); $('#mic').textContent = '⏹ Lopeta';
    };
  }
  $('#save').onclick = ev => {
    ev.preventDefault();
    const d = readForm(spec, frm);
    const err = validate(type, spec, d); if (err) return toast(err);
    if (type === 'sleep' && d.bed) d.hours = String(sleepHours(d.bed, d.ts));
    const ts = d.ts; delete d.ts;
    if (type === 'headache' && !d.med) { d.medHelped = null; d.dose = d.dose || ''; }
    if (editing) { editing.ts = ts; editing.data = d; editing.updatedAt = localISO(); }
    else state.entries.push({ id: uid(), personId: p.id, type, ts, data: d, createdAt: localISO(), planId: plan?.id || undefined });
    save(); toast('Tallennettu ✓');
    location.hash = editing ? '#/historia' : '#/';
  };
  if ($('#del')) $('#del').onclick = ev => {
    ev.preventDefault(); if (!confirm('Poistetaanko merkintä?')) return;
    state.entries = state.entries.filter(e => e.id !== editing.id); save(); toast('Poistettu'); location.hash = '#/historia';
  };
}

function viewHistory(q) {
  const p = activePerson(); setTitle('Merkinnät');
  const filter = q.get('t') || '';
  const types = [...new Set(state.entries.filter(e => e.personId === p.id).map(e => e.type))];
  const list = state.entries.filter(e => e.personId === p.id && (!filter || e.type === filter)).sort((a, b) => b.ts.localeCompare(a.ts));
  const limit = +(q.get('n') || 100);
  let html = `<div class="row noprint"><select id="tf" style="flex:1"><option value="">Kaikki merkinnät (${state.entries.filter(e => e.personId === p.id).length})</option>${types.map(t => `<option value="${t}" ${t === filter ? 'selected' : ''}>${TYPES[t].label}</option>`).join('')}</select></div>`;
  let cur = '';
  html += '<div class="card list">';
  if (!list.length) html += '<p class="muted small" style="margin:0">Ei merkintöjä.</p>';
  for (const e of list.slice(0, limit)) {
    const dk = e.ts.slice(0, 10);
    if (dk !== cur) { cur = dk; html += `<div class="small muted" style="padding-top:10px;font-weight:700">${fmtDay(e.ts)}${dk.slice(0, 4) !== String(new Date().getFullYear()) ? dk.slice(0, 4) : ''}</div>`; }
    html += itemHTML(e);
  }
  html += '</div>';
  if (list.length > limit) html += `<p><a class="btn block" href="#/historia?t=${filter}&n=${limit + 200}">Näytä lisää</a></p>`;
  app().innerHTML = html;
  $('#tf').onchange = e => { location.hash = '#/historia' + (e.target.value ? '?t=' + e.target.value : ''); };
  bindItems();
}

function viewPlans(q = new URLSearchParams()) {
  setTitle('Seurannat');
  const fresh = q.get('uusi') ? state.plans.find(x => x.id === q.get('uusi')) : null;
  const p = activePerson();
  const mine = state.plans.filter(x => x.personId === p.id).sort((a, b) => b.start.localeCompare(a.start));
  const active = mine.filter(x => planActive(x) || daysBetween(new Date(), parseLocal(x.start)) > 0);
  const old = mine.filter(x => !active.includes(x));
  const planCard = pl => {
    const st = parseLocal(pl.start), end = addDays(st, pl.days - 1);
    let total = 0, done = 0;
    for (let i = 0; i < pl.days; i++) { const d = addDays(st, i); if (d > new Date()) break; const s = slotStatus(pl, d); total += s.length; done += s.filter(x => x.entry).length; }
    return `<div class="card"><div class="t"><b>${TYPES[pl.type].ic} ${esc(planLabel(pl))}</b></div>
      <div class="small muted">${fmtDate(pl.start)}–${fmtDate(localISO(end))} · klo ${pl.times.map(t => t.replace(':', '.')).join(' ja ')}${pl.interval > 1 ? ` · ${pl.interval} päivän välein` : ''}</div>
      <div class="small">${total ? `Kirjattu ${done}/${total} tähänastisesta mittauskerrasta` : 'Alkaa myöhemmin'}</div>
      ${planActive(pl) || daysBetween(new Date(), parseLocal(pl.start)) > 0 ? reminderButtons(pl) : ''}
      <div class="row" style="margin-top:8px"><a class="btn small" href="#/raportti?from=${pl.start}&to=${dayKey(end)}">Raportti</a>
      <button class="btn small danger" data-delplan="${pl.id}">Poista</button></div></div>`;
  };
  app().innerHTML = `
    <p class="small muted">Seurantajakso muistuttaa mittauksista puhelimen kalenterin kautta ja näyttää etusivulla, mitkä mittaukset on tehty.</p>
    ${fresh ? `<div class="notice"><b>Seuranta aloitettu.</b> Lisää vielä muistutukset kalenteriin: paina alta jokaista Google-kalenteri-painiketta ja tallenna tapahtuma.</div>` : ''}
    <a class="btn primary block" href="#/seuranta/uusi">+ Aloita uusi seuranta (${esc(p.name)})</a>
    <h2>Käynnissä ja tulossa</h2>${active.length ? active.map(planCard).join('') : '<p class="muted small">Ei käynnissä olevia seurantoja.</p>'}
    ${old.length ? `<h2>Päättyneet</h2>${old.map(planCard).join('')}` : ''}
    <div class="card small muted"><b>Näin muistutukset toimivat:</b> Androidissa paina <i>Google-kalenteri</i>-painiketta jokaiselle kellonajalle ja tallenna toistuva tapahtuma. Tarkista, että tapahtumalla on ilmoitus. iPhonessa ja muissa kalentereissa käytä <i>Muu kalenteri (.ics)</i> ja valitse <i>Lisää kaikki</i>. Kalenterimerkinnässä on linkki suoraan oikeaan lomakkeeseen.</div>`;
  $$('[data-ics]').forEach(b => b.onclick = () => { const pl = state.plans.find(x => x.id === b.dataset.ics); download(`neonota-${pl.type}-${pl.start}.ics`, planICS(pl), 'text/calendar'); });
  $$('[data-delplan]').forEach(b => b.onclick = () => {
    if (!confirm('Poistetaanko seuranta? Merkinnät säilyvät. Poista muistutukset tarvittaessa myös kalenterista.')) return;
    state.plans = state.plans.filter(x => x.id !== b.dataset.delplan); save(); route();
  });
}
function viewPlanForm(q) {
  setTitle('Uusi seuranta');
  const p = activePerson();
  const tid = q.get('t') || 'pef';
  const tpl = PLAN_TEMPLATES.find(t => t.id === tid) || PLAN_TEMPLATES[0];
  app().innerHTML = `
    <label class="f" style="margin-top:0">Seurannan tyyppi</label>
    <div class="chips" id="tpls">${PLAN_TEMPLATES.map(t => `<button type="button" class="chip" data-t="${t.id}" aria-pressed="${t.id === tpl.id}">${TYPES[t.type].ic} ${esc(t.title)}</button>`).join('')}</div>
    <div class="card small">${esc(tpl.desc)}</div>
    <div class="fields">
      ${tpl.id === 'med' ? `<div class="fw"><label class="f" for="pmed">Lääke</label><input id="pmed" list="dl_meds" placeholder="Esim. Flixotide 125 µg, 2 inhalaatiota"></div>` : ''}
      ${tpl.id === 'own' ? `<div class="fw"><label class="f" for="pmt">Mitattava</label><select id="pmt">${['pef', 'bp', 'spo2', 'weight', 'temp', 'glucose', 'custom', 'sleep', 'mood', 'headache', 'symptom'].map(t => `<option value="${t}">${TYPES[t].label}</option>`).join('')}</select></div>
        <div class="fw hide" id="pmnw"><label class="f" for="pmn">Oman mittauksen nimi</label><input id="pmn" list="dl_measures" placeholder="Esim. vyötärönympärys"></div>` : ''}
      <div class="fh"><label class="f" for="pstart">Alkaa</label><input id="pstart" type="date" value="${dayKey()}"></div>
      <div class="fh"><label class="f" for="pdays">Kesto (päivää)</label><input id="pdays" type="text" inputmode="numeric" value="${tpl.days}"></div>
      <div class="fw"><label class="f" for="ptimes">Kellonajat</label><input id="ptimes" value="${tpl.times.join(', ')}" placeholder="08:00, 20:00"><div class="small muted">Erota pilkulla, esim. 07:30, 20:00</div></div>
      <div class="fh"><label class="f" for="pint">Joka n:s päivä</label><input id="pint" type="text" inputmode="numeric" value="${tpl.interval}"></div>
    </div>
    ${datalists()}
    <p style="margin-top:18px"><button class="btn primary block" id="pcreate">Aloita seuranta</button></p>
    <p class="small muted">Seuranta koskee henkilöä <b>${esc(p.name)}</b>.</p>`;
  $$('#tpls .chip').forEach(b => b.onclick = () => { location.hash = '#/seuranta/uusi?t=' + b.dataset.t; });
  if ($('#pmt')) $('#pmt').onchange = () => $('#pmnw').classList.toggle('hide', $('#pmt').value !== 'custom');
  $('#pcreate').onclick = () => {
    const times = $('#ptimes').value.split(/[,;\s]+/).map(s => s.trim().replace('.', ':')).filter(Boolean)
      .map(s => /^\d{1,2}$/.test(s) ? s + ':00' : s).map(s => s.length === 4 ? '0' + s : s);
    if (!times.length || times.some(s => !/^([01]\d|2[0-3]):[0-5]\d$/.test(s))) return toast('Tarkista kellonajat, esim. 08:00, 20:00');
    const days = parseInt($('#pdays').value, 10), interval = Math.max(1, parseInt($('#pint').value, 10) || 1);
    if (!(days > 0 && days <= 366)) return toast('Kesto 1–366 päivää');
    const plan = { id: uid(), personId: p.id, type: tpl.id === 'own' ? $('#pmt').value : tpl.type, title: tpl.title, desc: tpl.desc, start: $('#pstart').value || dayKey(), days, times: times.sort(), interval, createdAt: localISO() };
    if (tpl.id === 'med') { plan.medName = $('#pmed').value.trim(); if (!plan.medName) return toast('Anna lääkkeen nimi'); }
    if (tpl.id === 'own') { plan.title = TYPES[plan.type].label + '-seuranta'; if (plan.type === 'custom') { plan.measure = $('#pmn').value.trim(); if (!plan.measure) return toast('Anna mittauksen nimi'); } }
    state.plans.push(plan); save();
    location.hash = '#/seuranta?uusi=' + plan.id;
  };
}

// ---------- kuvaajat ----------
function lineChart(series, from, to, opts = {}) {
  const W = 640, H = opts.h || 200, L = 40, R = 10, T = 12, B = 24;
  const pts = series.flatMap(s => s.points);
  if (!pts.length) return '';
  let ymin = Math.min(...pts.map(p => p.y)), ymax = Math.max(...pts.map(p => p.y));
  if (opts.yMin != null) ymin = Math.min(ymin, opts.yMin);
  const padY = (ymax - ymin) * 0.12 || 5; ymin = Math.floor((ymin - padY) / 5) * 5; ymax = Math.ceil((ymax + padY) / 5) * 5;
  const x0 = from.getTime(), x1 = addDays(to, 1).getTime();
  const X = t => L + (t - x0) / (x1 - x0) * (W - L - R), Y = v => T + (1 - (v - ymin) / (ymax - ymin)) * (H - T - B);
  let g = '';
  const steps = 4;
  for (let i = 0; i <= steps; i++) { const v = ymin + (ymax - ymin) * i / steps; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#8884" stroke-width="1"/><text x="${L - 5}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="currentColor">${Math.round(v)}</text>`; }
  const span = daysBetween(from, to) + 1, every = span <= 16 ? 2 : span <= 45 ? 7 : span <= 120 ? 14 : 30;
  for (let i = 0; i < span; i += every) { const d = addDays(from, i); g += `<text x="${X(d.getTime() + 432e5)}" y="${H - 6}" font-size="11" text-anchor="middle" fill="currentColor">${d.getDate()}.${d.getMonth() + 1}.</text>`; }
  for (const s of series) {
    const ps = [...s.points].sort((a, b) => a.x - b.x);
    if (ps.length > 1 && !s.noLine) g += `<polyline fill="none" stroke="${s.color}" stroke-width="2" points="${ps.map(p => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ')}"/>`;
    g += ps.map(p => `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="3" fill="${s.color}"/>`).join('');
  }
  const legend = series.length > 1 ? `<div class="legend">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join('')}</div>` : '';
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">${g}</svg>${legend}`;
}
function heatCalendar(from, to, valueByDay) {
  let html = '<div class="cal">';
  let m = new Date(from.getFullYear(), from.getMonth(), 1);
  while (m <= to) {
    const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    const off = (m.getDay() + 6) % 7;
    html += `<div class="m"><div class="mt">${MONTHS[m.getMonth()]}kuu ${m.getFullYear()}</div><div class="g">${['ma', 'ti', 'ke', 'to', 'pe', 'la', 'su'].map(w => `<div class="h">${w}</div>`).join('')}${'<div></div>'.repeat(off)}`;
    for (let i = 1; i <= days; i++) {
      const d = new Date(m.getFullYear(), m.getMonth(), i); const k = dayKey(d);
      const inR = d >= startOfDay(from) && d <= to; const v = valueByDay[k];
      html += `<div class="d" style="${v != null ? `background:${painColor(v)};color:#111;font-weight:700` : ''}${inR ? '' : ';opacity:.35'}">${i}</div>`;
    }
    html += '</div></div>'; m = new Date(m.getFullYear(), m.getMonth() + 1, 1);
  }
  return html + '</div><div class="legend">Kivun voimakkuus: <span><i style="background:' + painColor(2) + '"></i>1–3</span><span><i style="background:' + painColor(5) + '"></i>4–6</span><span><i style="background:' + painColor(8) + '"></i>7–10</span></div>';
}
const countBy = arr => { const m = {}; arr.forEach(x => { if (x != null && x !== '') m[x] = (m[x] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
const stat = (v, k) => `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div></div>`;

// ---------- raportti ----------
function viewReport(q) {
  const p = activePerson(); setTitle('Raportti');
  const today = startOfDay(new Date());
  let to = q.get('to') ? parseLocal(q.get('to')) : today;
  let from = q.get('from') ? parseLocal(q.get('from')) : addDays(to, -(+(q.get('d') || 90)) + 1);
  if (from > to) [from, to] = [to, from];
  const fk = dayKey(from), tk = dayKey(to);
  const E = state.entries.filter(e => e.personId === p.id && e.ts.slice(0, 10) >= fk && e.ts.slice(0, 10) <= tk).sort((a, b) => a.ts.localeCompare(b.ts));
  const span = daysBetween(from, to) + 1;
  const firstEntry = state.entries.filter(e => e.personId === p.id).map(e => e.ts).sort()[0];
  const effFrom = firstEntry && firstEntry.slice(0, 10) > fk ? parseLocal(firstEntry.slice(0, 10)) : from;
  const effSpan = daysBetween(effFrom, to) + 1;
  const by = t => E.filter(e => e.type === t);
  const S = []; const summary = [];
  summary.push(`${p.name}: kotiseuranta ${fmtDate(fk)}–${fmtDate(tk)} (NeoNota)`);

  // Päänsärky
  const H = by('headache');
  if (H.length) {
    const daysH = [...new Set(H.map(e => e.ts.slice(0, 10)))];
    const per30 = daysH.length / effSpan * 30;
    const ints = H.map(e => e.data.intensity).filter(x => x != null);
    const maxByDay = {}; H.forEach(e => { const k = e.ts.slice(0, 10); maxByDay[k] = Math.max(maxByDay[k] ?? 0, e.data.intensity ?? 0); });
    const medDays = [...new Set([...H.filter(e => e.data.med).map(e => e.ts.slice(0, 10)), ...by('med').filter(e => /päänsär|särky|kipu/i.test(e.data.reason || '')).map(e => e.ts.slice(0, 10))])];
    const medPer30 = medDays.length / effSpan * 30;
    const dist = { 'lievä (1–3)': ints.filter(x => x >= 1 && x <= 3).length, 'kohtalainen (4–6)': ints.filter(x => x >= 4 && x <= 6).length, 'kova (7–10)': ints.filter(x => x >= 7).length };
    const tod = countBy(H.map(e => { const h = +e.ts.slice(11, 13); return h < 6 ? 'yö (0–6)' : h < 12 ? 'aamupäivä (6–12)' : h < 18 ? 'iltapäivä (12–18)' : 'ilta (18–24)'; }));
    const wd = countBy(H.map(e => WD[parseLocal(e.ts).getDay()]));
    const durs = countBy(H.map(e => e.data.duration).filter(Boolean).map(durLabel));
    const trig = countBy(H.flatMap(e => e.data.triggers || []));
    const loc = countBy(H.flatMap(e => e.data.location || []));
    const sym = countBy(H.flatMap(e => e.data.symptoms || []));
    const qual = countBy(H.map(e => e.data.quality));
    const meds = countBy(H.map(e => e.data.med));
    const helped = countBy(H.filter(e => e.data.med).map(e => e.data.medHelped));
    const impact = countBy(H.map(e => e.data.impact));
    const list = (arr, n) => arr.map(([k, c]) => `${esc(k)} ${c} (${pct(c, n)} %)`).join(', ') || '–';
    let sleepTxt = '';
    const sl = by('sleep');
    if (sl.length >= 5) {
      const sleepByDay = {}; sl.forEach(e => sleepByDay[e.ts.slice(0, 10)] = num(e.data.hours));
      const hd = new Set(daysH);
      const a = avg(Object.entries(sleepByDay).filter(([k]) => hd.has(k)).map(([, v]) => v)), b = avg(Object.entries(sleepByDay).filter(([k]) => !hd.has(k)).map(([, v]) => v));
      if (a != null && b != null) sleepTxt = `<p>Edellisen yön uni keskimäärin: päänsärkypäivinä <b>${fmtN(a, 1)} h</b>, muina päivinä <b>${fmtN(b, 1)} h</b>.</p>`;
    }
    S.push(`<h2>🤕 Päänsärky</h2>
      <div class="stats">${stat(H.length, 'kohtausta')}${stat(daysH.length, 'päänsärkypäivää')}${stat(fmtN(per30, 1), 'päänsärkypäivää / 30 pv')}${stat(fmtN(avg(ints), 1), 'voimakkuus keskim. (0–10)')}${stat(ints.length ? Math.max(...ints) : '–', 'voimakkain')}${stat(fmtN(medPer30, 1), 'särkylääkepäivää / 30 pv')}</div>
      ${medPer30 >= 10 ? `<div class="notice">Särkylääkettä on käytetty keskimäärin ${fmtN(medPer30, 1)} päivänä 30 päivän aikana. Ota tämä puheeksi lääkärin kanssa.</div>` : ''}
      <h3>Kalenteri</h3>${heatCalendar(from, to, maxByDay)}
      <h3>Yhteenveto</h3>
      <table><tbody>
      <tr><th class="l">Voimakkuus</th><td class="l">${Object.entries(dist).map(([k, c]) => `${k}: ${c}`).join(', ')}</td></tr>
      <tr><th class="l">Kesto</th><td class="l">${list(durs, H.length)}</td></tr>
      <tr><th class="l">Ajankohta</th><td class="l">${list(tod, H.length)}</td></tr>
      <tr><th class="l">Viikonpäivä</th><td class="l">${list(wd, H.length)}</td></tr>
      <tr><th class="l">Paikka</th><td class="l">${list(loc, H.length)}</td></tr>
      <tr><th class="l">Laatu</th><td class="l">${list(qual, H.length)}</td></tr>
      <tr><th class="l">Muut oireet</th><td class="l">${list(sym, H.length)}</td></tr>
      <tr><th class="l">Mahdolliset laukaisijat</th><td class="l">${list(trig, H.length)}</td></tr>
      <tr><th class="l">Lääkkeet</th><td class="l">${list(meds, H.length)}${helped.length ? `<br>Teho: ${list(helped, H.filter(e => e.data.med).length)}` : ''}</td></tr>
      <tr><th class="l">Vaikutus päivään</th><td class="l">${list(impact, H.length)}</td></tr>
      </tbody></table>${sleepTxt}
      <h3>Kohtaukset</h3><div class="tablewrap"><table><thead><tr><th>Pvm</th><th>Klo</th><th>Kipu</th><th>Kesto</th><th class="l">Lääke</th><th class="l">Laukaisijat / huom.</th></tr></thead><tbody>
      ${H.map(e => `<tr><td>${fmtDay(e.ts)}</td><td>${fmtTime(e.ts)}</td><td style="background:${painColor(e.data.intensity)};color:#111">${e.data.intensity ?? '–'}</td><td>${esc(durLabel(e.data.duration) || '–')}</td><td class="l">${esc([e.data.med, e.data.dose, e.data.medHelped ? '(' + e.data.medHelped.toLowerCase() + ')' : ''].filter(Boolean).join(' ') || '–')}</td><td class="l">${esc((e.data.triggers || []).join(', '))}</td></tr>`).join('')}
      </tbody></table></div>`);
    summary.push(`PÄÄNSÄRKY: ${H.length} kohtausta ${daysH.length} päivänä (${fmtN(per30, 1)} päivää / 30 pv). Voimakkuus keskimäärin ${fmtN(avg(ints), 1)}/10, voimakkain ${ints.length ? Math.max(...ints) : '–'}/10.`);
    if (durs.length) summary.push(`Tavallisin kesto ${durs[0][0]}. Yleisin ajankohta ${tod[0][0]}.`);
    if (trig.length) summary.push(`Mahdolliset laukaisijat: ${trig.slice(0, 4).map(([k, c]) => `${k.toLowerCase()} ${c} krt`).join(', ')}.`);
    if (sym.length) summary.push(`Muut oireet: ${sym.slice(0, 4).map(([k, c]) => `${k.toLowerCase()} ${c} krt`).join(', ')}.`);
    summary.push(`Särkylääke ${medDays.length} päivänä (${fmtN(medPer30, 1)} / 30 pv)${meds.length ? ': ' + meds.map(([k, c]) => `${k} ${c} krt`).join(', ') : ''}.${helped.length ? ' Teho: ' + helped.map(([k, c]) => `${k.toLowerCase()} ${c}`).join(', ') + '.' : ''}`);
    const absent = H.filter(e => e.data.impact === 'Jäi pois koulusta tai töistä').length; if (absent) summary.push(`Poissa koulusta tai töistä ${absent} kertaa.`);
  }

  // PEF
  const P = by('pef');
  if (P.length) {
    const rows = {}; P.forEach(e => { const k = e.ts.slice(0, 10); rows[k] = rows[k] || {}; const slot = (e.data.timing === 'Ilta' ? 'i' : e.data.timing === 'Aamu' ? 'a' : (+e.ts.slice(11, 13) < 13 ? 'a' : 'i')) + (e.data.post ? 'p' : ''); rows[k][slot] = e; });
    const cell = e => e ? `${[e.data.b1, e.data.b2, e.data.b3].filter(x => x !== '' && x != null).join(' / ')}<br><b>${pefBest(e.data)}</b>` : '';
    const pre = P.filter(e => !e.data.post).map(e => pefBest(e.data));
    const hasPost = P.some(e => e.data.post);
    const morning = P.filter(e => !e.data.post && (e.data.timing === 'Aamu' || (e.data.timing !== 'Ilta' && +e.ts.slice(11, 13) < 13)));
    const evening = P.filter(e => !e.data.post && !morning.includes(e));
    S.push(`<h2>🌬️ PEF-seuranta</h2>
      <div class="stats">${stat(Object.keys(rows).length, 'mittauspäivää')}${stat(fmtN(Math.max(...pre.filter(x => x != null), 0)), 'korkein (l/min)')}${stat(fmtN(Math.min(...pre.filter(x => x != null))), 'matalin (l/min)')}${stat(fmtN(avg(morning.map(e => pefBest(e.data)))), 'aamut keskim.')}${stat(fmtN(avg(evening.map(e => pefBest(e.data)))), 'illat keskim.')}</div>
      ${lineChart([{ label: 'Aamu (paras)', color: '#2f6fd6', points: morning.map(e => ({ x: parseLocal(e.ts).getTime(), y: pefBest(e.data) })) }, { label: 'Ilta (paras)', color: '#e05a47', points: evening.map(e => ({ x: parseLocal(e.ts).getTime(), y: pefBest(e.data) })) }, ...(hasPost ? [{ label: 'Lääkkeen jälkeen', color: '#2e9d62', noLine: true, points: P.filter(e => e.data.post).map(e => ({ x: parseLocal(e.ts).getTime(), y: pefBest(e.data) })) }] : [])], from, to)}
      <h3>Seurantataulukko (l/min, kolme puhallusta ja paras)</h3>
      <div class="tablewrap"><table><thead><tr><th rowspan="2">Pvm</th><th colspan="${hasPost ? 2 : 1}">Aamu</th><th colspan="${hasPost ? 2 : 1}">Ilta</th><th rowspan="2" class="l">Oireet</th></tr>
      <tr><th>ennen</th>${hasPost ? '<th>lääkkeen jälkeen</th>' : ''}<th>ennen</th>${hasPost ? '<th>lääkkeen jälkeen</th>' : ''}</tr></thead><tbody>
      ${Object.keys(rows).sort().map(k => { const r = rows[k]; const sy = [...new Set(Object.values(r).flatMap(e => e.data.symptoms || []))].join(', '); return `<tr><td>${fmtDay(k)}</td><td>${cell(r.a)}</td>${hasPost ? `<td>${cell(r.ap)}</td>` : ''}<td>${cell(r.i)}</td>${hasPost ? `<td>${cell(r.ip)}</td>` : ''}<td class="l">${esc(sy)}</td></tr>`; }).join('')}
      </tbody></table></div>`);
    summary.push(`PEF: ${Object.keys(rows).length} mittauspäivää. Parhaat arvot ${fmtN(Math.min(...pre.filter(x => x != null)))}–${fmtN(Math.max(...pre.filter(x => x != null), 0))} l/min, aamut keskimäärin ${fmtN(avg(morning.map(e => pefBest(e.data))))}, illat ${fmtN(avg(evening.map(e => pefBest(e.data))))} l/min.`);
  }

  // Verenpaine
  const BP = by('bp');
  if (BP.length) {
    const isMorning = e => e.data.timing === 'Aamu' || (e.data.timing !== 'Ilta' && +e.ts.slice(11, 13) < 13);
    const meas = BP.flatMap(e => [[e.data.s1, e.data.d1, e.data.p1], [e.data.s2, e.data.d2, e.data.p2]].map(([s, d, pp]) => ({ e, s: num(s), d: num(d), p: num(pp), m: isMorning(e) })).filter(x => x.s != null && x.d != null));
    const A = arr => `${fmtN(avg(arr.map(x => x.s)))}/${fmtN(avg(arr.map(x => x.d)))}`;
    const rows = {}; BP.forEach(e => { const k = e.ts.slice(0, 10); rows[k] = rows[k] || {}; rows[k][isMorning(e) ? 'a' : 'i'] = e; });
    const c = (e, n) => { if (!e) return ''; const s = e.data['s' + n], d = e.data['d' + n], p = e.data['p' + n]; return s ? `${esc(s)}/${esc(d)}${p ? ` <span class="muted">${esc(p)}</span>` : ''}` : ''; };
    S.push(`<h2>❤️ Kotiverenpaine</h2>
      <div class="stats">${stat(A(meas), 'kaikki keskim. (mmHg)')}${stat(A(meas.filter(x => x.m)), 'aamut keskim.')}${stat(A(meas.filter(x => !x.m)), 'illat keskim.')}${stat(fmtN(avg(meas.map(x => x.p))), 'syke keskim.')}${stat(meas.length, 'mittausta')}${stat(Object.keys(rows).length, 'mittauspäivää')}</div>
      ${lineChart([{ label: 'Yläpaine', color: '#e05a47', points: BP.map(e => ({ x: parseLocal(e.ts).getTime(), y: bpAvg(e.data).s })).filter(p => p.y != null) }, { label: 'Alapaine', color: '#2f6fd6', points: BP.map(e => ({ x: parseLocal(e.ts).getTime(), y: bpAvg(e.data).d })).filter(p => p.y != null) }], from, to)}
      <h3>Mittaukset (yläpaine/alapaine mmHg, syke)</h3>
      <div class="tablewrap"><table><thead><tr><th rowspan="2">Pvm</th><th colspan="2">Aamu</th><th colspan="2">Ilta</th></tr><tr><th>1.</th><th>2.</th><th>1.</th><th>2.</th></tr></thead><tbody>
      ${Object.keys(rows).sort().map(k => `<tr><td>${fmtDay(k)}</td><td>${c(rows[k].a, 1)}</td><td>${c(rows[k].a, 2)}</td><td>${c(rows[k].i, 1)}</td><td>${c(rows[k].i, 2)}</td></tr>`).join('')}
      </tbody></table></div><p class="small muted">Keskiarvo on laskettu kaikista kirjatuista mittauksista. Käsi: ${esc(countBy(BP.map(e => e.data.arm)).map(([k, c]) => `${k.toLowerCase()} ${c}`).join(', ') || 'ei merkitty')}.</p>`);
    summary.push(`VERENPAINE: ${meas.length} mittausta ${Object.keys(rows).length} päivänä. Keskiarvo ${A(meas)} mmHg (aamut ${A(meas.filter(x => x.m))}, illat ${A(meas.filter(x => !x.m))}), syke keskimäärin ${fmtN(avg(meas.map(x => x.p)))}.`);
  }

  // Yksinkertaiset mittaukset
  const simple = [
    ['spo2', '🫁 Happisaturaatio', e => num(e.data.spo2), '%', 0, e => [e.data.pulse ? `syke ${e.data.pulse}` : '', e.data.situation, e.data.o2 ? 'lisähappi' : ''].filter(Boolean).join(', ')],
    ['weight', '⚖️ Paino', e => num(e.data.kg), 'kg', 1, () => ''],
    ['temp', '🌡️ Lämpö', e => num(e.data.c), '°C', 1, e => [e.data.method, e.data.med].filter(Boolean).join(', ')],
    ['glucose', '🩸 Verensokeri', e => num(e.data.mmol), 'mmol/l', 1, e => e.data.timing || ''],
  ];
  for (const [t, title, val, unit, dec, extra] of simple) {
    const X = by(t); if (!X.length) continue;
    const vals = X.map(val).filter(v => v != null);
    const chg = t === 'weight' && vals.length > 1 ? stat((vals[vals.length - 1] - vals[0] > 0 ? '+' : '') + fmtN(vals[vals.length - 1] - vals[0], 1), 'muutos (kg)') : '';
    S.push(`<h2>${title}</h2><div class="stats">${stat(X.length, 'mittausta')}${stat(fmtN(avg(vals), dec), `keskim. (${unit})`)}${stat(fmtN(Math.min(...vals), dec), 'pienin')}${stat(fmtN(Math.max(...vals), dec), 'suurin')}${chg}</div>
      ${X.length > 1 ? lineChart([{ label: title, color: '#2f6fd6', points: X.map(e => ({ x: parseLocal(e.ts).getTime(), y: val(e) })).filter(p => p.y != null) }], from, to, { h: 170 }) : ''}
      <details ${X.length <= 20 ? 'open' : ''}><summary class="small noprint">Mittaukset</summary><div class="tablewrap"><table><thead><tr><th>Pvm</th><th>Klo</th><th>${unit}</th><th class="l">Huom.</th></tr></thead><tbody>
      ${X.map(e => `<tr><td>${fmtDay(e.ts)}</td><td>${fmtTime(e.ts)}</td><td><b>${fmtN(val(e), dec)}</b></td><td class="l">${esc([extra(e), e.data.notes].filter(Boolean).join(' · '))}</td></tr>`).join('')}</tbody></table></div></details>`);
    summary.push(`${title.replace(/^\S+ /, '').toUpperCase()}: ${X.length} mittausta, keskimäärin ${fmtN(avg(vals), dec)} ${unit} (${fmtN(Math.min(...vals), dec)}–${fmtN(Math.max(...vals), dec)}).`);
  }
  const C = by('custom');
  for (const [name] of countBy(C.map(e => e.data.name))) {
    const X = C.filter(e => e.data.name === name);
    S.push(`<h2>📏 ${esc(name)}</h2><div class="tablewrap"><table><thead><tr><th>Pvm</th><th>Klo</th><th>Arvo</th><th class="l">Huom.</th></tr></thead><tbody>${X.map(e => `<tr><td>${fmtDay(e.ts)}</td><td>${fmtTime(e.ts)}</td><td><b>${esc(e.data.value)} ${esc(e.data.unit || '')}</b></td><td class="l">${esc(e.data.notes || '')}</td></tr>`).join('')}</tbody></table></div>`);
    summary.push(`${name}: ${X.map(e => `${fmtDay(e.ts)} ${e.data.value} ${e.data.unit || ''}`.trim()).slice(-6).join('; ')}`);
  }
  const SY = by('symptom');
  if (SY.length) {
    S.push(`<h2>🤒 Muut oireet</h2><div class="tablewrap"><table><thead><tr><th>Pvm</th><th>Klo</th><th class="l">Oire</th><th>Voim.</th><th class="l">Kesto / huom.</th></tr></thead><tbody>${SY.map(e => `<tr><td>${fmtDay(e.ts)}</td><td>${fmtTime(e.ts)}</td><td class="l">${esc(e.data.what)}</td><td>${e.data.intensity ?? '–'}</td><td class="l">${esc([e.data.duration, e.data.notes].filter(Boolean).join(' · '))}</td></tr>`).join('')}</tbody></table></div>`);
    summary.push(`MUUT OIREET: ${countBy(SY.map(e => e.data.what)).map(([k, c]) => `${k} ${c} krt`).join(', ')}.`);
  }
  const M = by('med');
  if (M.length) {
    const byName = countBy(M.map(e => e.data.name));
    S.push(`<h2>💊 Lääkkeet</h2><table><thead><tr><th class="l">Lääke</th><th>Kertoja</th><th>Päiviä</th><th class="l">Syyt</th></tr></thead><tbody>${byName.map(([n, c]) => { const X = M.filter(e => e.data.name === n); return `<tr><td class="l">${esc(n)}</td><td>${c}</td><td>${new Set(X.map(e => e.ts.slice(0, 10))).size}</td><td class="l">${esc([...new Set(X.map(e => e.data.reason).filter(Boolean))].join(', '))}</td></tr>`; }).join('')}</tbody></table>`);
    summary.push(`LÄÄKKEET: ${byName.map(([n, c]) => `${n} ${c} krt`).join(', ')}.`);
  }
  const SL = by('sleep'), MO = by('mood');
  if (SL.length || MO.length) {
    let h = '<h2>😴 Uni ja vointi</h2><div class="stats">';
    if (SL.length) h += stat(fmtN(avg(SL.map(e => num(e.data.hours))), 1) + ' h', `uni keskim. (${SL.length} yötä)`) + stat(countBy(SL.map(e => e.data.quality))[0]?.[0] || '–', 'tavallisin unen laatu');
    if (MO.length) h += stat(fmtN(avg(MO.map(e => num(e.data.mood))), 1), `mieliala keskim. (1–5, ${MO.length} pv)`) + stat(MO.filter(e => e.data.stress === '3').length, 'paljon stressiä, päivää');
    S.push(h + '</div>');
    if (SL.length) summary.push(`UNI: keskimäärin ${fmtN(avg(SL.map(e => num(e.data.hours))), 1)} h (${SL.length} yötä).`);
  }
  const N = E.filter(e => e.type === 'note' || (e.data.notes && e.type !== 'headache'));
  if (N.length) S.push(`<h2>📝 Muistiinpanot</h2><table><tbody>${N.map(e => `<tr><td style="white-space:nowrap">${fmtDay(e.ts)}</td><td class="l">${e.type !== 'note' ? `<span class="muted">${TYPES[e.type].label}:</span> ` : ''}${esc(e.data.text || e.data.notes)}</td></tr>`).join('')}</tbody></table>`);

  const ranges = [[30, '30 pv'], [90, '3 kk'], [180, '6 kk'], [365, 'vuosi']];
  app().innerHTML = `
    <div class="noprint">
      <div class="chips">${ranges.map(([d, l]) => `<button class="chip" data-d="${d}" aria-pressed="${!q.get('from') && +(q.get('d') || 90) === d}">${l}</button>`).join('')}</div>
      <div class="row" style="margin-top:10px"><input type="date" id="rf" value="${fk}" style="flex:1"><span>–</span><input type="date" id="rt" value="${tk}" style="flex:1"></div>
      <div class="row" style="margin-top:10px"><button class="btn primary" id="copy" style="flex:1">📋 Kopioi tiivistelmä</button><button class="btn" id="print" style="flex:1">🖨️ Tulosta / PDF</button></div>
      <p class="small muted">Tiivistelmän voi liittää esimerkiksi Maisan viestiin. Tulosta / PDF tekee koko raportista PDF-tiedoston.</p>
    </div>
    <div class="card report">
      <div class="head"><div><b style="font-size:20px">${esc(p.name)}</b><div class="muted small">Kotiseuranta ${fmtDate(fk)}–${fmtDate(tk)} (${span} pv)</div></div><div class="muted small">Tulostettu ${fmtDate(localISO())}<br>NeoNota</div></div>
      ${S.length ? S.join('') : '<p class="muted">Valitulla aikavälillä ei ole merkintöjä.</p>'}
      <p class="small muted" style="margin-top:20px">Kirjaukset on tehty kotona NeoNota-sovelluksella. Sovellus laskee määrät ja keskiarvot, mutta ei tulkitse arvoja.${effFrom > from ? ` Kirjaukset alkoivat ${fmtDate(localISO(effFrom))}, ja määrät 30 päivää kohden on laskettu siitä alkaen.` : ''}</p>
    </div>`;
  $$('[data-d]').forEach(b => b.onclick = () => { location.hash = '#/raportti?d=' + b.dataset.d; });
  const go = () => { location.hash = `#/raportti?from=${$('#rf').value}&to=${$('#rt').value}`; };
  $('#rf').onchange = go; $('#rt').onchange = go;
  $('#print').onclick = () => window.print();
  $('#copy').onclick = async () => {
    const txt = summary.join('\n');
    try { await navigator.clipboard.writeText(txt); toast('Tiivistelmä kopioitu'); }
    catch (e) { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('Tiivistelmä kopioitu'); }
  };
}

// ---------- asetukset ----------
function viewSettings(q = new URLSearchParams()) {
  setTitle('Asetukset');
  const counts = id => state.entries.filter(e => e.personId === id).length;
  const hasSample = state.people.some(p => p.sample);
  const ap = activePerson(); const tiles = tilesOf(ap);
  const order = [...tiles, ...ALL_TILES.filter(t => !tiles.includes(t))];
  app().innerHTML = `
    <h2 id="pikavalinnat" style="margin-top:4px">Etusivun pikavalinnat: ${esc(ap.name)}</h2>
    <div class="card list" id="tiles">
      <p class="small muted" style="margin-top:0">Valitse, mitkä kirjaustyypit näkyvät etusivulla ja missä järjestyksessä. Ensimmäinen näkyy isona painikkeena. Järjestys on henkilökohtainen.</p>
      ${order.map((t, i) => `<div class="item" style="cursor:default;align-items:center;padding:6px 0" data-t="${t}">
        <input type="checkbox" ${tiles.includes(t) ? 'checked' : ''} aria-label="Näytä ${TYPES[t].label}">
        <span class="ic">${TYPES[t].ic}</span><div style="flex:1" class="t">${TYPES[t].label}</div>
        <button class="btn small" data-up aria-label="Ylös" ${i === 0 ? 'disabled' : ''}>▲</button><button class="btn small" data-down aria-label="Alas" ${i === order.length - 1 ? 'disabled' : ''}>▼</button></div>`).join('')}
      <p style="margin-bottom:0"><button class="btn small" id="tilesreset">Palauta oletus</button></p></div>
    <h2>Vanhojen tietojen tuonti</h2>
    <div class="card"><p class="small" style="margin-top:0">Tuo aiemmat merkinnät esim. Excelistä tai Google Sheetsistä valmiin pohjan avulla.</p>
      <a class="btn block" href="#/asetukset/tuonti">📥 Tuo vanhat tiedot</a></div>
    <h2>Henkilöt</h2>
    <div class="card list">${state.people.map(p => `<div class="item" style="cursor:default;align-items:center"><span class="dot" style="background:${p.color}"></span><div style="flex:1"><div class="t">${esc(p.name)}</div><div class="small muted">${counts(p.id)} merkintää</div></div>
      <button class="btn small" data-ren="${p.id}">Nimeä</button><button class="btn small danger" data-delp="${p.id}">Poista</button></div>`).join('')}
      <p style="margin-bottom:0"><button class="btn block" id="addp">+ Lisää henkilö</button></p></div>
    <h2>Varmuuskopio</h2>
    <div class="card"><p class="small">Tiedot ovat vain tässä laitteessa. Jos puhelin hajoaa tai selaimen tiedot tyhjennetään, merkinnät katoavat. Tallenna varmuuskopio esim. iCloudiin tai Driveen.</p>
      <p class="small muted">Viimeisin varmuuskopio: ${state.lastBackup ? fmtDate(state.lastBackup) : 'ei koskaan'}</p>
      <div class="row"><button class="btn primary" id="bk" style="flex:1">💾 Tallenna varmuuskopio</button><label class="btn" style="flex:1">📂 Palauta<input type="file" id="rs" accept=".json,application/json" class="hide"></label></div></div>
    <h2>Esimerkkidata</h2>
    <div class="card"><p class="small">Esimerkkidata lisää kaksi kuvitteellista henkilöä, joilla on päänsärkyjä, PEF- ja verenpainemittauksia. Siitä näkee, miltä raportti näyttää.</p>
      ${hasSample ? '<button class="btn danger block" id="rmsample">Poista esimerkkidata</button>' : '<button class="btn block" id="addsample">Lisää esimerkkidata</button>'}</div>
    <h2>Tietoja</h2>
    <div class="card small">
      <p><b>NeoNota ${APP_VERSION}</b>, perheen terveyspäiväkirja.</p>
      <p>Tiedot tallentuvat vain tämän laitteen selaimeen eikä niitä lähetetä minnekään. Sovellus on muistiinpanoväline: se laskee määriä ja keskiarvoja, mutta ei tulkitse mittauksia eikä anna hoito-ohjeita. Se ei ole lääkinnällinen laite. Toimi aina lääkärin tai hoitajan ohjeiden mukaan.</p>
      <p>© 2026 Tuomas Ojanperä. Julkaistu MIT-lisenssillä.</p>
      <p><button class="btn small danger" id="wipe">Poista kaikki tiedot tästä laitteesta</button></p></div>`;
  $('#addp').onclick = () => { if (addPersonPrompt()) route(); };
  const keepScroll = fn => { const y = window.scrollY; fn(); window.scrollTo(0, y); };
  const readTiles = () => $$('#tiles .item').filter(el => $('input', el).checked).map(el => el.dataset.t);
  const saveTiles = () => { ap.tiles = readTiles(); save(); };
  $$('#tiles .item').forEach(el => {
    $('input', el).onchange = saveTiles;
    $('[data-up]', el).onclick = () => { const pr = el.previousElementSibling; if (pr && pr.classList.contains('item')) { el.parentNode.insertBefore(el, pr); saveTiles(); keepScroll(() => viewSettings(q)); } };
    $('[data-down]', el).onclick = () => { const nx = el.nextElementSibling; if (nx && nx.classList.contains('item')) { el.parentNode.insertBefore(nx, el); saveTiles(); keepScroll(() => viewSettings(q)); } };
  });
  $('#tilesreset').onclick = () => { delete ap.tiles; save(); keepScroll(() => viewSettings(q)); };
  if (q.get('osio') === 'pikavalinnat') $('#pikavalinnat').scrollIntoView();
  $$('[data-ren]').forEach(b => b.onclick = () => { const p = person(b.dataset.ren); const n = prompt('Uusi nimi:', p.name); if (n && n.trim()) { p.name = n.trim(); save(); route(); } });
  $$('[data-delp]').forEach(b => b.onclick = () => {
    const p = person(b.dataset.delp);
    if (!confirm(`Poistetaanko ${p.name} ja kaikki hänen ${counts(p.id)} merkintäänsä? Tätä ei voi perua.`)) return;
    state.people = state.people.filter(x => x.id !== p.id); state.entries = state.entries.filter(e => e.personId !== p.id); state.plans = state.plans.filter(x => x.personId !== p.id);
    if (state.activePerson === p.id) state.activePerson = state.people[0]?.id || null; save(); route();
  });
  $('#bk').onclick = async () => {
    const txt = JSON.stringify({ app: 'NeoNota', exported: localISO(), ...state }, null, 1);
    const name = `neonota-varmuuskopio-${dayKey()}.json`;
    const file = typeof File === 'function' ? new File([txt], name, { type: 'application/json' }) : null;
    let ok = false;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'NeoNota-varmuuskopio' }); ok = true; } catch (e) { if (e.name === 'AbortError') return; }
    }
    if (!ok) download(name, txt, 'application/json');
    state.lastBackup = localISO(); save(); toast('Varmuuskopio tehty'); route();
  };
  $('#rs').onchange = async ev => {
    const f = ev.target.files[0]; if (!f) return;
    try {
      const s = JSON.parse(await f.text());
      if (!s || !Array.isArray(s.entries) || !Array.isArray(s.people)) throw new Error('format');
      const mode = confirm(`Varmuuskopiossa on ${s.people.length} henkilöä ja ${s.entries.length} merkintää.\n\nOK = yhdistä nykyisiin tietoihin\nPeruuta = valitse seuraavaksi korvaaminen`);
      if (mode) {
        const ids = new Set(state.entries.map(e => e.id)); const pids = new Set(state.people.map(p => p.id)); const plids = new Set(state.plans.map(p => p.id));
        s.people.forEach(p => { if (!pids.has(p.id)) state.people.push(p); });
        s.entries.forEach(e => { if (!ids.has(e.id)) state.entries.push(e); });
        (s.plans || []).forEach(p => { if (!plids.has(p.id)) state.plans.push(p); });
      } else {
        if (!confirm('Korvataanko KAIKKI nykyiset tiedot varmuuskopiolla?')) return;
        const d = defaultState(); delete s.app; delete s.exported; state = { ...d, ...s, custom: { ...d.custom, ...(s.custom || {}) } };
      }
      if (!person(state.activePerson)) state.activePerson = state.people[0]?.id || null;
      save(); toast('Varmuuskopio palautettu'); route();
    } catch (e) { alert('Tiedostoa ei voitu lukea. Valitse NeoNotan varmuuskopio (.json).'); }
  };
  if ($('#addsample')) $('#addsample').onclick = () => { addSampleData(); toast('Esimerkkidata lisätty'); route(); };
  if ($('#rmsample')) $('#rmsample').onclick = () => {
    const ids = new Set(state.people.filter(p => p.sample).map(p => p.id));
    state.people = state.people.filter(p => !p.sample); state.entries = state.entries.filter(e => !ids.has(e.personId)); state.plans = state.plans.filter(p => !ids.has(p.personId));
    if (!person(state.activePerson)) state.activePerson = state.people[0]?.id || null; save(); toast('Esimerkkidata poistettu'); location.hash = '#/'; route();
  };
  $('#wipe').onclick = () => {
    if (!confirm('Poistetaanko kaikki henkilöt ja merkinnät tästä laitteesta?')) return;
    if (!confirm('Oletko varma? Tätä ei voi perua ilman varmuuskopiota.')) return;
    state = defaultState(); save(); location.hash = '#/'; route();
  };
}

// ---------- vanhojen tietojen tuonti (CSV / liitetty taulukko) ----------
const IMPORT_TYPES = {
  headache: ['päänsärky', 'paansarky', 'särky', 'headache'], symptom: ['oire', 'muu oire'], pef: ['pef'], bp: ['verenpaine', 'rr', 'vp'],
  spo2: ['happisaturaatio', 'saturaatio', 'spo2', 'happi'], weight: ['paino'], temp: ['lämpö', 'lampo', 'kuume'], glucose: ['verensokeri', 'sokeri'],
  sleep: ['uni'], med: ['lääke', 'laake', 'lääkkeet'], mood: ['vointi', 'mieliala', 'päivän vointi'], note: ['muistiinpano', 'huomio', 'huom'], custom: ['oma', 'oma mittaus', 'muu mittaus'],
};
const IMPORT_HELP = [
  ['päänsärky', 'voimakkuus 0–10', 'kesto minuutteina', 'lääke ja annos'],
  ['oire', 'oire', 'voimakkuus 0–10', 'kesto'],
  ['pef', '1. puhallus', '2. puhallus', '3. puhallus'],
  ['verenpaine', 'yläpaine', 'alapaine', 'syke'],
  ['happisaturaatio', '%', 'syke', ''],
  ['paino', 'kg', '', ''],
  ['lämpö', '°C', '', ''],
  ['verensokeri', 'mmol/l', '', ''],
  ['uni', 'tunnit TAI nukahti klo', 'heräsi klo', ''],
  ['lääke', 'nimi', 'annos', 'syy'],
  ['vointi', 'mieliala 1–5', '', ''],
  ['muistiinpano', '', '', ''],
  ['oma', 'mittauksen nimi', 'arvo', 'yksikkö'],
];
const IMPORT_TEMPLATE = [
  ['Henkilö', 'Päivämäärä', 'Kellonaika', 'Tyyppi', 'Arvo 1', 'Arvo 2', 'Arvo 3', 'Lisätiedot'],
  ['Neo', '3.11.2026', '15.30', 'päänsärky', '6', '90', 'Burana 200 mg', 'Otsassa, auttoi vähän'],
  ['Neo', '4.11.2026', '', 'uni', '21.45', '7.00', '', ''],
  ['Neo', '5.11.2026', '', 'uni', '8,5', '', '', ''],
  ['Neo', '5.11.2026', '19.00', 'lämpö', '38,2', '', '', 'Flunssa'],
  ['Tuomas', '6.11.2026', '7.30', 'verenpaine', '138', '86', '68', ''],
  ['Tuomas', '6.11.2026', '8.00', 'pef', '450', '470', '460', ''],
  ['Tuomas', '7.11.2026', '7.00', 'paino', '84,2', '', '', ''],
  ['Neo', '8.11.2026', '12.00', 'muistiinpano', '', '', '', 'Kouluterveydenhoitajan käynti'],
];
function parseTable(text) {
  text = text.replace(/^\uFEFF/, '');
  const first = text.split(/\r?\n/).find(l => l.trim()) || '';
  const delim = first.includes('\t') ? '\t' : (first.split(';').length >= first.split(',').length ? ';' : ',');
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; continue; }
    if (c === '"' && cur === '') q = true;
    else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.map(r => r.map(x => x.trim())).filter(r => r.some(x => x));
}
function parseDateFi(s) {
  s = String(s).trim(); let m, y, mo, d;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else if ((m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})/))) { [d, mo, y] = [+m[1], +m[2], +m[3]]; if (y < 100) y += 2000; }
  else return null;
  const dt = new Date(y, mo - 1, d);
  return dt.getMonth() === mo - 1 && dt.getDate() === d ? dt : null;
}
function parseTimeFi(s) {
  const m = String(s).trim().match(/^(\d{1,2})(?:[.:](\d{2}))?(?::\d{2})?$/);
  if (!m || +m[1] > 23 || +(m[2] || 0) > 59) return null;
  return `${pad(+m[1])}:${m[2] || '00'}`;
}
const isTimeLike = s => /^\d{1,2}[.:]\d{2}$/.test(String(s).trim()) && parseTimeFi(s) != null;
function rowsToEntries(rows) {
  if (!rows.length) return { items: [], errors: ['Taulukko on tyhjä.'] };
  let col = { henkilö: 0, pvm: 1, klo: 2, tyyppi: 3, a1: 4, a2: 5, a3: 6, lisä: 7 };
  const head = rows[0].map(h => h.toLowerCase());
  if (head.some(h => h.startsWith('tyyppi'))) {
    const f = (...names) => head.findIndex(h => names.some(n => h.startsWith(n)));
    col = { henkilö: f('henkilö', 'nimi'), pvm: f('päivämäärä', 'pvm', 'päivä'), klo: f('kellonaika', 'klo', 'aika'), tyyppi: f('tyyppi'), a1: f('arvo 1', 'arvo1'), a2: f('arvo 2', 'arvo2'), a3: f('arvo 3', 'arvo3'), lisä: f('lisätiedot', 'huom', 'lisä') };
    rows = rows.slice(1);
  }
  const g = (r, k) => (col[k] >= 0 ? (r[col[k]] ?? '') : '').trim();
  const items = [], errors = [];
  rows.forEach((r, i) => {
    const line = i + 2, typeTxt = g(r, 'tyyppi').toLowerCase();
    if (!typeTxt || typeTxt.startsWith('#')) return;
    const type = Object.keys(IMPORT_TYPES).find(t => IMPORT_TYPES[t].includes(typeTxt));
    if (!type) return errors.push(`Rivi ${line}: tuntematon tyyppi "${g(r, 'tyyppi')}"`);
    const day = parseDateFi(g(r, 'pvm')); if (!day) return errors.push(`Rivi ${line}: päivämäärää "${g(r, 'pvm')}" ei tunnistettu`);
    let time = g(r, 'klo') ? parseTimeFi(g(r, 'klo')) : (type === 'sleep' ? '07:00' : '12:00');
    if (!time) return errors.push(`Rivi ${line}: kellonaikaa "${g(r, 'klo')}" ei tunnistettu`);
    const a1 = g(r, 'a1'), a2 = g(r, 'a2'), a3 = g(r, 'a3'), notes = g(r, 'lisä');
    const n = v => v === '' ? '' : (num(v) == null ? NaN : String(num(v)));
    let d = { notes };
    switch (type) {
      case 'headache': {
        const it = num(a1); if (it == null || it < 0 || it > 10) return errors.push(`Rivi ${line}: päänsäryn voimakkuus 0–10 puuttuu`);
        const mins = num(a2);
        const dose = (a3.match(/\d+(?:[.,]\d+)?\s?(?:mg|g|ml)/i) || [''])[0];
        d = { intensity: Math.round(it), duration: mins == null ? null : mins < 30 ? '15' : mins < 60 ? '45' : mins <= 120 ? '90' : mins <= 240 ? '180' : mins <= 720 ? '480' : '900',
          location: [], quality: null, symptoms: [], triggers: [], med: a3.replace(dose, '').trim(), dose, medHelped: null, impact: null, notes };
        break;
      }
      case 'symptom': if (!a1) return errors.push(`Rivi ${line}: oire puuttuu`); d = { what: a1, intensity: num(a2) == null ? null : Math.round(num(a2)), duration: a3, notes }; break;
      case 'pef': d = { timing: +time.slice(0, 2) < 13 ? 'Aamu' : 'Ilta', b1: n(a1), b2: n(a2), b3: n(a3), post: false, symptoms: [], notes }; if (pefBest(d) == null) return errors.push(`Rivi ${line}: PEF-arvo puuttuu`); break;
      case 'bp': d = { timing: +time.slice(0, 2) < 13 ? 'Aamu' : 'Ilta', s1: n(a1), d1: n(a2), p1: n(a3), s2: '', d2: '', p2: '', arm: null, notes }; if (!(num(a1) && num(a2))) return errors.push(`Rivi ${line}: ylä- ja alapaine tarvitaan`); break;
      case 'spo2': d = { spo2: n(a1), pulse: n(a2), situation: null, o2: false, notes }; if (!num(a1)) return errors.push(`Rivi ${line}: saturaatio puuttuu`); break;
      case 'weight': d = { kg: n(a1), notes }; if (!num(a1)) return errors.push(`Rivi ${line}: paino puuttuu`); break;
      case 'temp': d = { c: n(a1), method: null, med: '', notes }; if (!num(a1)) return errors.push(`Rivi ${line}: lämpö puuttuu`); break;
      case 'glucose': d = { mmol: n(a1), timing: null, notes }; if (!num(a1)) return errors.push(`Rivi ${line}: verensokeri puuttuu`); break;
      case 'sleep': {
        if (isTimeLike(a1) && isTimeLike(a2)) {
          const bedT = parseTimeFi(a1), wakeT = parseTimeFi(a2);
          const wake = new Date(day.getFullYear(), day.getMonth(), day.getDate(), +wakeT.slice(0, 2), +wakeT.slice(3));
          let bed = new Date(day.getFullYear(), day.getMonth(), day.getDate(), +bedT.slice(0, 2), +bedT.slice(3));
          if (bed >= wake) bed = addDays(bed, -1);
          time = wakeT; d = { bed: localISO(bed), hours: String(sleepHours(localISO(bed), localISO(wake))), wakings: '', quality: null, notes };
        } else { if (num(a1) == null) return errors.push(`Rivi ${line}: unen tunnit tai nukahtamis- ja heräämisaika puuttuu`); d = { hours: String(num(a1)), wakings: '', quality: a2 || null, notes }; }
        break;
      }
      case 'med': if (!a1) return errors.push(`Rivi ${line}: lääkkeen nimi puuttuu`); d = { name: a1, dose: a2, reason: a3, notes }; break;
      case 'mood': d = { mood: num(a1) ? String(Math.round(num(a1))) : null, notes }; break;
      case 'note': if (!notes && !a1) return errors.push(`Rivi ${line}: muistiinpano on tyhjä`); d = { text: notes || a1 }; break;
      case 'custom': if (!a1 || !a2) return errors.push(`Rivi ${line}: mittauksen nimi ja arvo tarvitaan`); d = { name: a1, value: a2, unit: a3, notes }; break;
    }
    if (Object.values(d).some(v => typeof v === 'string' && v === 'NaN')) return errors.push(`Rivi ${line}: luku ei kelpaa`);
    const ts = `${dayKey(day)}T${time}`;
    items.push({ who: g(r, 'henkilö'), type, ts, data: d });
  });
  return { items, errors };
}
function viewImport() {
  setTitle('Tuo vanhat tiedot');
  const last = (state.imports || []).slice(-1)[0];
  app().innerHTML = `
    <div class="card small"><p style="margin-top:0"><b>Näin tuot vanhat merkinnät:</b></p>
      <ol style="padding-left:20px;margin:0">
        <li>Lataa pohja ja avaa se Excelissä tai Google Sheetsissä.</li>
        <li>Kirjoita yksi merkintä per rivi. Esimerkkirivit voi poistaa.</li>
        <li>Valitse ja kopioi taulukon rivit (otsikkorivin kanssa) ja liitä ne alla olevaan kenttään. Vaihtoehtoisesti tallenna taulukko CSV-tiedostona ja valitse se.</li>
      </ol></div>
    <p><button class="btn block" id="tpl">⬇️ Lataa pohja (CSV)</button></p>
    <details class="card small"><summary><b>Sarakkeet tyypeittäin</b></summary>
      <p>Päivämäärä muodossa 3.11.2026, kellonaika muodossa 15.30 (voi jättää tyhjäksi). Henkilö nimellä. Jos henkilöä ei ole, hänet luodaan. Tyhjä henkilö = ${esc(activePerson().name)}.</p>
      <div class="tablewrap"><table><thead><tr><th class="l">Tyyppi</th><th class="l">Arvo 1</th><th class="l">Arvo 2</th><th class="l">Arvo 3</th></tr></thead><tbody>
      ${IMPORT_HELP.map(r => `<tr>${r.map(c => `<td class="l">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>
    <label class="f" for="imptxt">Liitä taulukon rivit tähän</label>
    <textarea id="imptxt" style="min-height:140px;font-family:monospace;font-size:13px" placeholder="Henkilö	Päivämäärä	Kellonaika	Tyyppi	Arvo 1	Arvo 2	Arvo 3	Lisätiedot"></textarea>
    <div class="row" style="margin-top:10px"><label class="btn" style="flex:1">📂 Valitse CSV-tiedosto<input type="file" id="impfile" accept=".csv,.txt,.tsv,text/csv,text/plain" class="hide"></label>
      <button class="btn primary" id="imprev" style="flex:1">Esikatsele</button></div>
    <div id="impout"></div>
    ${last ? `<div class="card small">Viimeisin tuonti ${fmtDate(last.ts)}: ${last.count} merkintää. <button class="btn small danger" id="impundo">Peru tuonti</button></div>` : ''}`;
  $('#tpl').onclick = () => download('neonota-tuontipohja.csv', '\uFEFF' + IMPORT_TEMPLATE.map(r => r.join(';')).join('\r\n') + '\r\n', 'text/csv');
  $('#impfile').onchange = async ev => { const f = ev.target.files[0]; if (f) { $('#imptxt').value = await f.text(); preview(); } };
  $('#imprev').onclick = preview;
  if ($('#impundo')) $('#impundo').onclick = () => {
    if (!confirm(`Poistetaanko viimeisimmässä tuonnissa lisätyt ${last.count} merkintää?`)) return;
    state.entries = state.entries.filter(e => e.importId !== last.id);
    state.people = state.people.filter(p => p.importId !== last.id || state.entries.some(e => e.personId === p.id));
    if (!person(state.activePerson)) state.activePerson = state.people[0]?.id || null;
    state.imports = state.imports.filter(x => x.id !== last.id); save(); toast('Tuonti peruttu'); route();
  };
  function preview() {
    const { items, errors } = rowsToEntries(parseTable($('#imptxt').value));
    const findP = name => name ? state.people.find(p => p.name.toLowerCase() === name.toLowerCase()) : activePerson();
    const newPeople = [...new Set(items.filter(it => !findP(it.who)).map(it => it.who))];
    const dupKey = e => `${e.personId}|${e.type}|${e.ts}`;
    const existing = new Set(state.entries.map(dupKey));
    let dups = 0;
    items.forEach(it => { const p = findP(it.who); it.dup = !!p && existing.has(`${p.id}|${it.type}|${it.ts}`); if (it.dup) dups++; });
    const fresh = items.filter(it => !it.dup);
    const counts = countBy(fresh.map(it => TYPES[it.type].label));
    $('#impout').innerHTML = `<div class="card">
      <p style="margin-top:0"><b>${fresh.length} merkintää valmiina tuotavaksi</b>${counts.length ? ': ' + counts.map(([k, c]) => `${esc(k)} ${c}`).join(', ') : ''}.</p>
      ${dups ? `<p class="small muted">${dups} riviä ohitetaan, koska samanlainen merkintä on jo olemassa.</p>` : ''}
      ${newPeople.length ? `<p class="small">Luodaan uudet henkilöt: <b>${newPeople.map(esc).join(', ')}</b></p>` : ''}
      ${errors.length ? `<div class="notice">${errors.length} riviä ei voitu lukea:<br>${errors.slice(0, 15).map(esc).join('<br>')}${errors.length > 15 ? '<br>…' : ''}</div>` : ''}
      ${fresh.length ? `<div class="tablewrap"><table><thead><tr><th class="l">Henkilö</th><th>Aika</th><th class="l">Merkintä</th></tr></thead><tbody>
        ${fresh.slice(0, 8).map(it => `<tr><td class="l">${esc(it.who || activePerson().name)}</td><td>${fmtDate(it.ts)} ${fmtTime(it.ts)}</td><td class="l">${TYPES[it.type].ic} ${esc(entrySummary(it))}</td></tr>`).join('')}
        </tbody></table></div>${fresh.length > 8 ? `<p class="small muted">… ja ${fresh.length - 8} muuta</p>` : ''}
        <p style="margin-bottom:0"><button class="btn primary block" id="impgo">Tuo ${fresh.length} merkintää</button></p>` : ''}</div>`;
    if ($('#impgo')) $('#impgo').onclick = () => {
      const batch = { id: uid(), ts: localISO(), count: fresh.length };
      for (const name of newPeople) state.people.push({ id: uid(), name, color: COLORS[state.people.length % COLORS.length], importId: batch.id });
      for (const it of fresh) { const p = findP(it.who); state.entries.push({ id: uid(), personId: p.id, type: it.type, ts: it.ts, data: it.data, createdAt: batch.ts, importId: batch.id }); }
      state.imports = [...(state.imports || []), batch]; save();
      toast(`Tuotiin ${fresh.length} merkintää`); location.hash = '#/historia';
    };
  }
}

// ---------- Google-kalenteri (Android) ----------
function gcalLink(plan, i) {
  const p = person(plan.personId); const time = plan.times[i];
  const slotName = plan.times.length === 2 ? (i === 0 ? 'aamu' : 'ilta') : time.replace(':', '.');
  const base = location.href.split('#')[0];
  const ymd = plan.start.replace(/-/g, ''), hm = time.replace(':', '');
  const endD = new Date(2000, 0, 1, +time.slice(0, 2), +time.slice(3) + 10);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Helsinki';
  const prm = new URLSearchParams({
    action: 'TEMPLATE', text: `${TYPES[plan.type].ic} ${planLabel(plan)} ${slotName}${p ? ' – ' + p.name : ''}`,
    dates: `${ymd}T${hm}00/${ymd}T${pad(endD.getHours())}${pad(endD.getMinutes())}00`, ctz: tz,
    recur: `RRULE:FREQ=DAILY;INTERVAL=${plan.interval || 1};COUNT=${Math.ceil(plan.days / (plan.interval || 1))}`,
    details: `${plan.desc || ''}\nKirjaa NeoNotaan: ${base}#/uusi/${plan.type}?plan=${plan.id}`,
  });
  return 'https://calendar.google.com/calendar/render?' + prm.toString();
}
function reminderButtons(pl) {
  return `<div class="small muted" style="margin-top:8px">Muistutukset kalenteriin:</div><div class="row" style="margin-top:4px">
    ${pl.times.map((t, i) => `<a class="btn small primary" target="_blank" rel="noopener" href="${esc(gcalLink(pl, i))}">📅 Google-kalenteri klo ${t.replace(':', '.')}</a>`).join('')}
    <button class="btn small" data-ics="${pl.id}">Muu kalenteri (.ics)</button></div>`;
}

// ---------- esimerkkidata ----------
function addSampleData() {
  let seed = 42; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = a => a[Math.floor(rnd() * a.length)];
  const kid = { id: uid(), name: 'Esimerkki: Lapsi', color: COLORS[1], sample: true };
  const adult = { id: uid(), name: 'Esimerkki: Aikuinen', color: COLORS[2], sample: true };
  state.people.push(kid, adult);
  const today = startOfDay(new Date()); const E = [];
  const at = (d, h, m) => localISO(new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m));
  for (let i = 89; i >= 0; i--) {
    const d = addDays(today, -i);
    const sleep = Math.round((8.5 + (rnd() - 0.6) * 3) * 2) / 2;
    E.push({ id: uid(), personId: kid.id, type: 'sleep', ts: at(d, 7, 0), data: { hours: String(sleep), quality: sleep < 7.5 ? 'Huono' : sleep < 8.5 ? 'Kohtalainen' : 'Hyvä' } });
    const p = 0.18 + (sleep < 7.5 ? 0.2 : 0) + (d.getDay() === 1 ? 0.1 : 0);
    if (rnd() < p) {
      const it = Math.min(10, Math.max(1, Math.round(3 + rnd() * 5 + (sleep < 7.5 ? 1 : 0))));
      const med = it >= 5 && rnd() < 0.75 ? pick(MED_DEFAULTS) : '';
      const trig = []; if (sleep < 7.5) trig.push('Huono tai lyhyt uni'); if (rnd() < 0.35) trig.push('Liian vähän juomista'); if (rnd() < 0.3) trig.push('Ruutuaika'); if (rnd() < 0.2) trig.push('Stressi tai jännitys');
      E.push({ id: uid(), personId: kid.id, type: 'headache', ts: at(d, pick([8, 11, 13, 14, 15, 17, 19]), pick([0, 15, 30, 45])), data: {
        intensity: it, duration: pick(['45', '90', '90', '180', '480']), location: [pick(['Otsa', 'Otsa', 'Ohimot', 'Koko pää'])], quality: pick(['Jomottava', 'Puristava', 'Sykkivä']),
        symptoms: it >= 6 ? [pick(['Pahoinvointi', 'Valonarkuus', 'Väsymys'])] : [], triggers: trig, med, dose: med ? (med.startsWith('Ibu') ? '200 mg' : '500 mg') : '',
        medHelped: med ? pick(['Auttoi', 'Auttoi', 'Auttoi vähän', 'Ei auttanut']) : null, impact: it >= 7 ? pick(['Joutui lopettamaan tekemisen', 'Jäi pois koulusta tai töistä']) : pick(['Ei haitannut', 'Haittasi vähän']), notes: '' } });
    }
    if (rnd() < 0.4) E.push({ id: uid(), personId: kid.id, type: 'mood', ts: at(d, 19, 30), data: { mood: String(pick([3, 4, 4, 5, 2])), energy: pick(['1', '2', '2', '3']), stress: pick(['1', '1', '2', '3']), drink: pick(['Vähän', 'Normaalisti', 'Normaalisti']), screen: pick(['1–2 h', '2–4 h', 'alle 1 h']), exercise: pick(['Vähän', 'Paljon', 'Ei']) } });
  }
  // aikuinen: PEF 14 pv, verenpaineviikko, paino viikoittain
  const pefStart = addDays(today, -13);
  for (let i = 0; i < 14; i++) {
    const d = addDays(pefStart, i);
    for (const [h, tm, base] of [[7, 'Aamu', 430], [20, 'Ilta', 480]]) {
      if (rnd() < 0.08) continue;
      const v = () => String(Math.round((base + (rnd() - 0.5) * 50 - (i < 5 ? 30 : 0)) / 10) * 10);
      E.push({ id: uid(), personId: adult.id, type: 'pef', ts: at(d, h, pick([0, 10, 25])), data: { timing: tm, b1: v(), b2: v(), b3: v(), post: false, symptoms: i < 5 && rnd() < 0.5 ? ['Yskä'] : [], notes: '' } });
      if (tm === 'Aamu' && i % 4 === 0) E.push({ id: uid(), personId: adult.id, type: 'pef', ts: at(d, h, 45), data: { timing: tm, b1: String(base + 40), b2: String(base + 60), b3: String(base + 50), post: true, symptoms: [], notes: '' } });
    }
  }
  const bpStart = addDays(today, -40);
  for (let i = 0; i < 7; i++) {
    const d = addDays(bpStart, i);
    for (const [h, tm] of [[7, 'Aamu'], [21, 'Ilta']]) {
      const s = () => String(Math.round(138 + (rnd() - 0.5) * 18)), di = () => String(Math.round(86 + (rnd() - 0.5) * 10)), pp = () => String(Math.round(68 + (rnd() - 0.5) * 12));
      E.push({ id: uid(), personId: adult.id, type: 'bp', ts: at(d, h, pick([5, 15, 30])), data: { timing: tm, s1: s(), d1: di(), p1: pp(), s2: s(), d2: di(), p2: pp(), arm: 'Vasen' } });
    }
  }
  for (let w = 12; w >= 0; w--) E.push({ id: uid(), personId: adult.id, type: 'weight', ts: at(addDays(today, -w * 7), 7, 5), data: { kg: String(Math.round((86.5 - (12 - w) * 0.25 + (rnd() - 0.5)) * 10) / 10) } });
  for (let i = 0; i < 5; i++) E.push({ id: uid(), personId: adult.id, type: 'spo2', ts: at(addDays(pefStart, i), 7, 15), data: { spo2: String(pick([95, 96, 97, 97, 98])), pulse: String(pick([66, 70, 74])), situation: 'Levossa' } });
  const nowISO = localISO();
  E.forEach(e => e.createdAt = e.ts);
  state.entries.push(...E.filter(e => e.ts <= nowISO));
  state.plans.push({ id: uid(), personId: adult.id, type: 'pef', title: 'PEF-seuranta', desc: PLAN_TEMPLATES[0].desc, start: dayKey(pefStart), days: 14, times: ['07:00', '20:00'], interval: 1, createdAt: localISO() });
  state.activePerson = kid.id;
  save();
}

// ---------- käynnistys ----------
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
route();
