import { SOURCES, lookup, getPron, parseQuery } from './providers.js';
import { getWord, putWord, newEntry, addUnique, lines } from './vocab.js';
import { getAudio, cached } from './audio.js';

const $ = (s) => document.querySelector(s);
const input = $('#q');
const box = $('#results');
const tabsEl = $('#tabs');
const modeEl = $('#mode');
const pendingEl = $('#pending');
const hintEl = $('#hint');
const helpEl = $('#help');
const pronEl = $('#pron');
const editorEl = $('#editor');

const params = new URLSearchParams(location.hash.slice(1));
const IS_WINDOW = params.get('win') === '1';

const state = {
  q: '',
  tab: 0,
  userSwitched: false,
  results: SOURCES.map(() => null),
  cursor: SOURCES.map(() => 0),
  mode: 'insert',
  vis: null,     // chế độ VISUAL: chỉ số mục làm điểm neo, null = tắt
  pending: '',   // 'g' | 'y'
  pron: null,    // { ipa: [], audio: [{url,label}] }
  saved: null,   // mục sổ từ của từ đang tra
  autoplay: false,
  pronWait: null,  // Promise: xong khi Longman + dictionaryapi trả về (tối đa 4 giây)
  audioSrc: {},
  audioErr: {},    // lý do lỗi từng nguồn, hiện khi rê chuột lên nút    // { US: 'Longman' | 'Youdao' | … | 'lỗi' }
  count: ''
};
let pendingTimer = null;

/* ---------- tiện ích ---------- */
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function closeUI() {
  if (IS_WINDOW) window.close();
  else parent.postMessage({ vd: 'close' }, '*');
}

function copy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  ta.remove();
  if (!ok && navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
  flash(ok ? 'Đã copy' : 'Copy…');
  if (state.mode === 'normal') document.body.focus();
}

let flashTimer = null;
function flash(msg) {
  hintEl.textContent = msg;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(updateHint, 1200);
}

function itemText(it) {
  return [it.head, it.pron, it.pos, it.text, ...(it.examples || [])].filter(Boolean).join(' ');
}

/* ---------- chế độ ---------- */
function setMode(m) {
  state.mode = m;
  state.vis = null;
  modeEl.textContent = m.toUpperCase();
  modeEl.className = 'mode ' + m;
  clearPending();
  if (m === 'insert') { input.focus(); input.select(); }
  else { input.blur(); document.body.focus(); }
  updateHint();
}

function updateHint() {
  hintEl.textContent = state.mode === 'insert'
    ? 'Enter tra · Esc → NORMAL · ? trợ giúp (NORMAL)'
    : 'j/k · h/l nguồn · p phát âm · m lưu từ · e ghi chú · / nhập · ? trợ giúp';
}

function setPending(p) {
  state.pending = p;
  pendingEl.textContent = (state.count || '') + (p || '');
  clearTimeout(pendingTimer);
  if (p) pendingTimer = setTimeout(clearPending, 1200);
}
function clearPending() {
  state.pending = ''; state.count = '';
  pendingEl.textContent = '';
  clearTimeout(pendingTimer);
}

/* ---------- hiển thị ---------- */
function renderTabs() {
  tabsEl.replaceChildren();
  SOURCES.forEach((s, i) => {
    const r = state.results[i];
    const t = el('div', 'tab' + (i === state.tab ? ' on' : ''));
    t.append(el('b', '', String(i + 1)), document.createTextNode(s.label));
    let n = '';
    if (r) n = r.loading ? '…' : r.error ? '!' : (r.items || []).filter((x) => x.type !== 'text').length || '–';
    if (n !== '') t.append(el('span', 'n', String(n)));
    t.addEventListener('mousedown', (e) => { e.preventDefault(); switchTab(i); });
    tabsEl.append(t);
  });
}

function render() {
  renderTabs();
  box.replaceChildren();
  const r = state.results[state.tab];
  if (!r) { box.append(el('div', 'msg', 'Gõ từ cần tra rồi nhấn Enter.')); return; }
  if (r.loading) { box.append(el('div', 'msg', 'Đang tải…')); return; }
  if (r.error) { box.append(el('div', 'msg err', 'Lỗi: ' + r.error)); return; }
  if (!r.items || !r.items.length) { box.append(el('div', 'msg', 'Không tìm thấy kết quả.')); return; }

  r.items.forEach((it, i) => {
    const d = el('div', 'item ' + it.type);
    d.dataset.i = i;
    if (it.type === 'head') {
      d.append(el('span', 'hw', it.head));
      if (it.pron) d.append(el('span', 'pron', it.pron));
      if (it.pos) d.append(el('span', 'pos', it.pos));
    } else if (it.type === 'term') {
      d.append(el('span', 'hw', it.head));
      if (it.pron) d.append(el('span', 'pron', it.pron));
      if (it.text) d.append(el('span', 'def', it.text));
      (it.examples || []).forEach((x) => d.append(el('div', 'ex', x)));
    } else {
      if (it.pos) d.append(el('span', 'pos', it.pos));
      d.append(document.createTextNode(it.text || ''));
      (it.examples || []).forEach((x) => d.append(el('div', 'ex', x)));
    }
    d.addEventListener('mousedown', (e) => {
      e.preventDefault();
      setCursor(i, false);
      if (it.search) runSearch(it.search);
    });
    box.append(d);
  });
  setCursor(state.cursor[state.tab], true);
}

function nodes() { return [...box.querySelectorAll('.item')]; }

function setCursor(i, scroll = true) {
  const list = nodes();
  if (!list.length) return;
  i = Math.max(0, Math.min(list.length - 1, i));
  state.cursor[state.tab] = i;
  list.forEach((n, k) => n.classList.toggle('cur', k === i));
  if (state.vis != null) {
    const a = Math.min(state.vis, i), b = Math.max(state.vis, i);
    list.forEach((n, k) => n.classList.toggle('sel', k >= a && k <= b));
  } else list.forEach((n) => n.classList.remove('sel'));
  if (scroll) {
    const n = list[i];
    if (i === 0) box.scrollTop = 0;
    else n.scrollIntoView({ block: 'nearest' });
  }
}

function currentItem() {
  const r = state.results[state.tab];
  return r && r.items ? r.items[state.cursor[state.tab]] : null;
}

function switchTab(i) {
  state.vis = null;
  const n = SOURCES.length;
  state.tab = ((i % n) + n) % n;
  state.userSwitched = true;
  render();
}

/* ---------- phát âm ---------- */
// p = giọng Mỹ (US), P = giọng Anh (UK). Ưu tiên file mp3 (Longman → dictionaryapi), không có thì dùng giọng máy.
let audioEl = null;

function queryWord() { return parseQuery(state.q); }

function tts(label, why) {
  const { q } = queryWord();
  if (!q || !window.speechSynthesis) return flash('Không phát được: ' + (why || 'không có giọng đọc'));
  const lang = label === 'UK' ? 'en-GB' : 'en-US';
  const voices = speechSynthesis.getVoices();
  if (!voices.length) { flash('Không phát được' + (why ? ' (' + why + ')' : '') + ' và máy không có giọng đọc'); }
  const u = new SpeechSynthesisUtterance(q);
  u.lang = lang;
  const v = voices.find((x) => x.lang.replace('_', '-') === lang);
  if (v) u.voice = v;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
  if (voices.length) flash('▶ ' + label + ' (giọng máy' + (why ? ' · ' + why : '') + ')');
}

// Ứng viên theo thứ tự: file của Longman, rồi dictionaryapi.dev (audio.js tự thêm Youdao, Google).
function candidates(label) {
  const list = state.pron ? state.pron.audio : [];
  return list.filter((x) => x.label === label).map((x) => ({
    url: x.url,
    src: /ldoceonline|cloudfront/.test(x.url) ? 'Longman' : 'dictionaryapi'
  }));
}

function playBlob(blob) {
  if (audioEl) { audioEl.pause(); URL.revokeObjectURL(audioEl.src); }
  const a = new Audio(URL.createObjectURL(blob));
  audioEl = a;
  return a.play().then(() => null, (e) => (e.name === 'NotAllowedError' ? 'trình duyệt chặn tự phát' : 'không giải mã được file (' + e.name + ')'));
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);

async function play(label) {
  const { q, lang } = queryWord();
  if (!q || lang !== 'en') return;
  speechSynthesis.cancel();
  // Có sẵn trong bộ nhớ đệm -> phát ngay, không chờ trang từ điển
  let got = await cached(q, label);
  if (!got) {
    flash('… đang tải âm thanh ' + label);
    if (state.pronWait) await withTimeout(state.pronWait, 4000);
    if (queryWord().q !== q) return;
    try { got = await getAudio(q, label, candidates(label)); }
    catch (e) {
      state.audioSrc[label] = 'lỗi';
      state.audioErr[label] = e.message;
      renderPron();
      const other = label === 'US' ? 'UK' : 'US';
      const alt = (await cached(q, other)) || (await getAudio(q, other, candidates(other)).catch(() => null));
      if (alt && !(await playBlob(alt.blob))) {
        flash('Không có file ' + label + ' → phát giọng ' + other + ' · ' + alt.src + ' (rê chuột lên nút ' + label + ' xem lý do)');
        return;
      }
      return tts(label, 'mọi nguồn lỗi — ' + e.message);
    }
  }
  const err = await playBlob(got.blob);
  if (err) return tts(label, err);
  state.audioSrc[label] = got.src;
  renderPron();
  flash('▶ ' + label + ' · ' + got.src + (got.cached ? ' (đã lưu)' : ''));
}

// Tải sẵn cả hai giọng ngay sau khi tra, để bấm p / P là phát ngay và lỗi mạng được thử lại sớm.
async function prefetch(q) {
  if (state.pronWait) await withTimeout(state.pronWait, 4000);
  for (const label of ['US', 'UK']) {
    if (queryWord().q !== q) return;
    getAudio(q, label, candidates(label)).then(
      (r) => { if (queryWord().q === q) { state.audioSrc[label] = r.src; renderPron(); } },
      (e) => { if (queryWord().q === q) { state.audioSrc[label] = 'lỗi'; state.audioErr[label] = e.message; renderPron(); } }
    );
  }
}

function mergePron(p, front) {
  if (!p) return;
  const cur = state.pron || { ipa: [], audio: [] };
  (p.ipa ? [].concat(p.ipa) : []).forEach((x) => { if (x && !cur.ipa.includes(x)) cur.ipa.push(x); });
  // Giữ mọi file (chỉ bỏ trùng URL); file Longman luôn đứng trước để được thử đầu tiên.
  const add = (p.audio || []).filter((a) => !cur.audio.some((b) => b.url === a.url));
  cur.audio = front ? add.concat(cur.audio) : cur.audio.concat(add);
  state.pron = cur;
  renderPron();
}

function renderPron() {
  const { q, lang } = queryWord();
  pronEl.replaceChildren();
  if (!q || lang !== 'en') { pronEl.hidden = true; return; }
  pronEl.hidden = false;
  if (state.saved) { const s = el('span', 'star', '★'); s.title = 'Đã có trong sổ từ'; pronEl.append(s); }
  const p = state.pron;
  if (p && p.ipa.length) pronEl.append(el('span', 'ipa', p.ipa.join('  ')));
  ['US', 'UK'].forEach((lb) => {
    const src = state.audioSrc[lb];
    const tag = !src ? ' ·…' : src === 'lỗi' ? ' ·máy' : ' ·' + src;
    const b = el('button', 'snd', '▶ ' + lb + (lb === 'US' ? ' (p)' : ' (P)') + tag);
    b.title = !src ? 'Đang tải file âm thanh' : src === 'lỗi' ? 'Không tải được file ' + lb + ' (bấm để thử lại):\n' + (state.audioErr[lb] || '').split(' | ').join('\n') : 'File từ ' + src;
    b.addEventListener('mousedown', (e) => { e.preventDefault(); play(lb); });
    pronEl.append(b);
  });
}

/* ---------- sổ từ vựng ---------- */
async function refreshSaved() {
  const { q } = queryWord();
  state.saved = q ? await getWord(q) : null;
  renderPron();
}

async function markWord() {
  const { q } = queryWord();
  if (!q) return;
  const e = (await getWord(q)) || newEntry(q);
  if (!e.ipa && state.pron && state.pron.ipa[0]) e.ipa = state.pron.ipa[0];
  const it = currentItem();
  let added = '';
  if (it && (it.type === 'sense' || it.type === 'term') && it.text) {
    addUnique(e.meanings, it.text);
    (it.examples || []).slice(0, 1).forEach((x) => addUnique(e.examples, x));
    added = ' + nghĩa';
  }
  await putWord(e);
  state.saved = e;
  renderPron();
  flash('★ Đã lưu "' + e.word + '"' + added + ' · e: ghi chú');
}

async function openEditor() {
  const { q } = queryWord();
  if (!q) return;
  const e = (await getWord(q)) || newEntry(q, state.pron && state.pron.ipa[0] || '');
  editing = e;
  $('#edTitle').textContent = '★ ' + e.word + (e.ipa ? '   ' + e.ipa : '');
  $('#edMeanings').value = e.meanings.join('\n');
  $('#edExamples').value = e.examples.join('\n');
  $('#edNote').value = e.note;
  editorEl.hidden = false;
  state.mode = 'edit';
  modeEl.textContent = 'NOTE';
  modeEl.className = 'mode edit';
  clearPending();
  input.blur();
  $('#edExamples').focus();
}

let editing = null;
async function closeEditor(save) {
  if (save && editing) {
    editing.meanings = lines($('#edMeanings').value);
    editing.examples = lines($('#edExamples').value);
    editing.note = $('#edNote').value.trim();
    await putWord(editing);
    state.saved = editing;
    flash('★ Đã lưu "' + editing.word + '"');
  }
  editing = null;
  editorEl.hidden = true;
  setMode('normal');
  renderPron();
}

function onEditKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); closeEditor(false); }
  else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); closeEditor(true); }
}

/* ---------- VISUAL: chọn nhiều mục rồi copy ---------- */
function setVisual(on) {
  state.vis = on ? state.cursor[state.tab] : null;
  modeEl.textContent = on ? 'VISUAL' : 'NORMAL';
  modeEl.className = 'mode ' + (on ? 'visual' : 'normal');
  setCursor(state.cursor[state.tab], false);
  if (on) flash('VISUAL · j/k mở rộng · y hoặc Enter copy · Esc hủy');
  else updateHint();
}

function copyVisual() {
  const r = state.results[state.tab];
  if (!r || !r.items || state.vis == null) return setVisual(false);
  const c = state.cursor[state.tab];
  const a = Math.min(state.vis, c), b = Math.max(state.vis, c);
  const txt = r.items.slice(a, b + 1).filter((x) => x.type !== 'text').map(itemText).join('\n');
  setVisual(false);
  copy(txt);
}

// v: có chữ đang bôi đen bằng chuột -> copy đúng đoạn đó; không thì vào/ra chế độ VISUAL
function onV() {
  if (state.vis != null) return copyVisual();
  const sel = (window.getSelection() || '').toString().trim();
  if (sel) { copy(sel); window.getSelection().removeAllRanges(); return; }
  if (!currentItem()) return;
  setVisual(true);
}

/* ---------- tra cứu ---------- */
async function runSearch(raw) {
  const q = (raw || '').trim();
  if (!q) return;
  state.q = q;
  input.value = q;
  state.userSwitched = false;
  state.tab = 0;
  state.results = SOURCES.map(() => ({ loading: true }));
  state.cursor = SOURCES.map(() => 0);
  state.vis = null;
  state.pron = null;
  state.saved = null;
  render();
  renderPron();
  refreshSaved();
  setMode('normal');
  state.audioSrc = {};
  state.audioErr = {};
  let ldoceDone;
  const ldoceP = new Promise((r) => { ldoceDone = r; });
  if (queryWord().lang === 'en') {
    const pronP = getPron(queryWord().q).then((p) => { if (state.q === q) mergePron(p); });
    state.pronWait = Promise.allSettled([pronP, ldoceP]);
    const word = queryWord().q;
    prefetch(word).then(() => { if (state.autoplay && queryWord().q === word) play('US'); });
  } else state.pronWait = null;

  SOURCES.forEach((s, i) => {
    lookup(s.id, q).then(
      (r) => r,
      (e) => ({ error: (e && e.message) || String(e) })
    ).then((r) => {
      if (state.q !== q) return; // đã có truy vấn mới
      state.results[i] = r;
      if (s.id === 'ldoce') {
        if (r && (r.audio || r.ipa)) mergePron({ ipa: r.ipa, audio: r.audio }, true);
        ldoceDone();
      }
      render();
    });
  });
}

/* ---------- phím ---------- */
function halfPage(dir) {
  box.scrollBy({ top: dir * box.clientHeight * 0.5 });
  const top = box.getBoundingClientRect().top;
  const list = nodes();
  const first = list.findIndex((n) => n.getBoundingClientRect().bottom > top + 4);
  if (first >= 0) setCursor(first, false);
}

function onInsertKey(e) {
  if (e.key === 'Enter') { e.preventDefault(); runSearch(input.value); }
  else if (e.key === 'Escape' || (e.ctrlKey && e.key === '[')) {
    e.preventDefault();
    if (state.results[state.tab] && state.q) setMode('normal');
    else closeUI();
  }
}

function onNormalKey(e) {
  const k = e.key;
  if (['Shift', 'Control', 'Alt', 'Meta'].includes(k)) return;

  // Ctrl-…
  if (e.ctrlKey && !e.altKey && !e.metaKey) {
    if (k === 'd') { e.preventDefault(); halfPage(1); }
    else if (k === 'u') { e.preventDefault(); halfPage(-1); }
    else if (k === 'f') { e.preventDefault(); halfPage(2); }
    else if (k === 'b') { e.preventDefault(); halfPage(-2); }
    else if (k === '[') { e.preventDefault(); closeUI(); }
    return;
  }
  if (e.altKey || e.metaKey) return;
  e.preventDefault();

  if (state.vis != null) {
    if (k === 'y' || k === 'v' || k === 'Enter') { copyVisual(); return; }
    if (k === 'Escape') { setVisual(false); return; }
  }

  // tổ hợp 2 phím
  if (state.pending === 'g') {
    clearPending();
    if (k === 'g') setCursor(0);
    else if (k === 't') switchTab(state.tab + 1);
    else if (k === 'T') switchTab(state.tab - 1);
    return;
  }
  if (state.pending === 'y') {
    clearPending();
    const r = state.results[state.tab];
    const it = currentItem();
    if (k === 'y' && it) copy(itemText(it));
    else if (k === 'w') copy(state.q);
    else if (k === 'a' && r && r.items) copy(r.items.map(itemText).join('\n'));
    return;
  }

  // số đếm
  if (/^[1-9]$/.test(k) || (k === '0' && state.count)) {
    state.count += k; setPending(''); return;
  }
  const n = parseInt(state.count || '1', 10);
  state.count = '';
  pendingEl.textContent = '';

  switch (k) {
    case 'j': case 'ArrowDown': setCursor(state.cursor[state.tab] + n); break;
    case 'k': case 'ArrowUp': setCursor(state.cursor[state.tab] - n); break;
    case 'G': setCursor(1e9); break;
    case 'g': state.count = ''; setPending('g'); break;
    case 'y': setPending('y'); break;
    case 'v': onV(); break;
    case 'h': case 'H': case 'ArrowLeft': switchTab(state.tab - 1); break;
    case 'l': case 'L': case 'ArrowRight': case 'Tab': switchTab(state.tab + (e.shiftKey && k === 'Tab' ? -1 : 1)); break;
    case '/': case 'i': case 'a': setMode('insert'); break;
    case 'I': input.value = ''; setMode('insert'); break;
    case 'Enter': { const it = currentItem(); if (it && it.search) runSearch(it.search); break; }
    case 'r': if (state.q) runSearch(state.q); break;
    case 'p': play('US'); break;
    case 'P': play('UK'); break;
    case 'm': markWord(); break;
    case 'e': openEditor(); break;
    case 'E': chrome.tabs.create({ url: chrome.runtime.getURL('vocab.html') }); break;
    case 'o': {
      const r = state.results[state.tab];
      if (r && r.url) chrome.tabs.create({ url: r.url });
      else flash('Nguồn này không có trang web');
      break;
    }
    case '?': helpEl.hidden = !helpEl.hidden; break;
    case 'q': case 'Escape':
      if (!helpEl.hidden) helpEl.hidden = true; else closeUI();
      break;
  }
}

document.addEventListener('keydown', (e) => {
  if (!helpEl.hidden && e.key !== '?' && e.key !== 'Escape' && e.key !== 'q') { helpEl.hidden = true; }
  if (state.mode === 'edit') onEditKey(e);
  else if (state.mode === 'insert') onInsertKey(e); else onNormalKey(e);
}, true);

// Click ra ngoài ô nhập -> NORMAL; click vào ô nhập -> INSERT
input.addEventListener('focus', () => { if (state.mode === 'normal') setMode('insert'); });
// Lấy lại focus khi quay về tab / cửa sổ (trang cha gửi thông điệp 'focus' hoặc iframe được focus lại)
function restoreFocus() {
  window.focus();
  if (state.mode === 'insert') input.focus();
  else if (state.mode === 'edit') { const t = editorEl.querySelector('textarea:focus') || $('#edExamples'); t.focus(); }
  else document.body.focus();
}
window.addEventListener('focus', restoreFocus);
window.addEventListener('message', (e) => {
  if (!e.data) return;
  if (e.data.vd === 'focus') restoreFocus();
  if (e.data.vd === 'probe') parent.postMessage({ vd: 'probe-reply', focused: document.hasFocus() }, '*');
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') restoreFocus(); });

/* ---------- khởi động ---------- */
render();
updateHint();
chrome.storage.local.get('autoplay').then((s) => { state.autoplay = !!s.autoplay; }).catch(() => {});
parent !== window && parent.postMessage({ vd: 'ready' }, '*');
window.focus();
const initial = params.get('q') || '';
if (initial) { input.value = initial; runSearch(initial); }
else setMode('insert');
