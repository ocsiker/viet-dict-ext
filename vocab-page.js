import { allWords, putWord, delWord, replaceAll, newEntry, lines } from './vocab.js';

const $ = (s) => document.querySelector(s);
const list = $('#list');
let data = {};

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function speak(w) {
  const u = new SpeechSynthesisUtterance(w);
  u.lang = 'en-US';
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

function view() {
  const f = $('#filter').value.trim().toLowerCase();
  const sort = $('#sort').value;
  let arr = Object.values(data);
  $('#count').textContent = `(${arr.length})`;
  if (f) arr = arr.filter((e) => [e.word, e.ipa, e.note, ...e.meanings, ...e.examples].join(' ').toLowerCase().includes(f));
  arr.sort((a, b) => sort === 'word' ? a.word.localeCompare(b.word) : (b[sort] || 0) - (a[sort] || 0));

  list.replaceChildren();
  if (!arr.length) {
    list.append(el('div', 'empty', Object.keys(data).length ? 'Không có từ nào khớp.' : 'Chưa có từ nào. Khi tra từ, nhấn m (NORMAL) để lưu vào đây.'));
    return;
  }
  arr.forEach((e) => list.append(card(e)));
}

function card(e) {
  const c = el('div', 'card');
  const top = el('div', 'top');
  top.append(el('span', 'w', e.word));
  if (e.ipa) top.append(el('span', 'ipa', e.ipa));
  const sp = el('button', '', '🔊'); sp.title = 'Phát âm'; sp.onclick = () => speak(e.word);
  top.append(el('span', 'spacer'), sp);
  const ed = el('button', '', 'Sửa'); ed.onclick = () => c.replaceWith(form(e));
  const del = el('button', 'danger', 'Xóa');
  del.onclick = () => { if (confirm(`Xóa "${e.word}"?`)) delWord(e.word); };
  top.append(ed, del);
  c.append(top);
  if (e.meanings.length) { const u = el('ul'); e.meanings.forEach((m) => u.append(el('li', '', m))); c.append(u); }
  if (e.examples.length) { const u = el('ul', 'ex'); e.examples.forEach((m) => u.append(el('li', '', m))); c.append(u); }
  if (e.note) c.append(el('div', 'note', e.note));
  return c;
}

function form(e) {
  const isNew = !e;
  e = e || newEntry('');
  const f = el('div', 'card form');
  const mk = (label, node) => { f.append(el('label', '', label), node); return node; };
  const word = mk('Từ', Object.assign(el('input'), { value: e.word }));
  const ipa = mk('IPA', Object.assign(el('input'), { value: e.ipa }));
  const mean = mk('Nghĩa (mỗi dòng một nghĩa)', Object.assign(el('textarea'), { value: e.meanings.join('\n') }));
  const ex = mk('Câu ví dụ (mỗi dòng một câu)', Object.assign(el('textarea'), { value: e.examples.join('\n') }));
  const note = mk('Ghi chú', Object.assign(el('textarea'), { value: e.note }));
  const row = el('div', 'row');
  const ok = el('button', '', 'Lưu'); const no = el('button', '', 'Hủy');
  ok.onclick = async () => {
    if (!word.value.trim()) return word.focus();
    if (!isNew && word.value.trim().toLowerCase() !== e.word.toLowerCase()) await delWord(e.word);
    await putWord({ ...e, word: word.value.trim(), ipa: ipa.value.trim(), meanings: lines(mean.value), examples: lines(ex.value), note: note.value.trim() });
  };
  no.onclick = view;
  row.append(ok, no); f.append(row);
  f.addEventListener('keydown', (k) => { if (k.key === 'Enter' && (k.ctrlKey || k.metaKey)) ok.click(); if (k.key === 'Escape') no.click(); });
  setTimeout(() => word.focus());
  return f;
}

/* ---------- xuất / nhập ---------- */
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const sorted = () => Object.values(data).sort((a, b) => a.word.localeCompare(b.word));
const csvCell = (s) => '"' + String(s).replace(/"/g, '""') + '"';
const tsvCell = (s) => String(s).replace(/[\t\r\n]+/g, ' ');

const exporters = {
  md: () => ['# Sổ từ vựng', '', ...sorted().flatMap((e) => [
    `## ${e.word}${e.ipa ? ' ' + e.ipa : ''}`,
    ...e.meanings.map((m) => `- ${m}`),
    ...(e.examples.length ? ['', ...e.examples.map((x) => `> ${x}`)] : []),
    ...(e.note ? ['', e.note] : []),
    ''
  ])].join('\n'),
  csv: () => '﻿' + ['word,ipa,meanings,examples,note,created']
    .concat(sorted().map((e) => [e.word, e.ipa, e.meanings.join('; '), e.examples.join(' | '), e.note, new Date(e.created).toISOString()].map(csvCell).join(','))).join('\r\n'),
  anki: () => sorted().map((e) => [
    tsvCell(e.word + (e.ipa ? '  ' + e.ipa : '')),
    tsvCell([e.meanings.join('<br>'), e.examples.map((x) => '<i>' + x + '</i>').join('<br>'), e.note].filter(Boolean).join('<br><br>'))
  ].join('\t')).join('\n'),
  json: () => JSON.stringify(data, null, 2)
};
const files = { md: ['vimdict-vocab.md', 'text/markdown'], csv: ['vimdict-vocab.csv', 'text/csv'], anki: ['vimdict-anki.txt', 'text/plain'], json: ['vimdict-vocab.json', 'application/json'] };

document.querySelectorAll('[data-exp]').forEach((b) => b.addEventListener('click', () => {
  const t = b.dataset.exp;
  download(files[t][0], exporters[t](), files[t][1] + ';charset=utf-8');
}));

$('#import').onclick = () => $('#file').click();
$('#file').onchange = async (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  try {
    const j = JSON.parse(await file.text());
    const incoming = Array.isArray(j) ? Object.fromEntries(j.map((e) => [e.word.toLowerCase(), e])) : j;
    let n = 0;
    for (const [key, e] of Object.entries(incoming)) {
      if (!e || !e.word) continue;
      const old = data[key];
      data[key] = old ? { ...old, ...e, meanings: [...new Set([...old.meanings, ...(e.meanings || [])])], examples: [...new Set([...old.examples, ...(e.examples || [])])] }
                      : { ipa: '', meanings: [], examples: [], note: '', created: Date.now(), updated: Date.now(), ...e };
      n++;
    }
    await replaceAll(data);
    alert(`Đã nhập ${n} từ.`);
  } catch (err) { alert('File không hợp lệ: ' + err.message); }
  ev.target.value = '';
};

$('#add').onclick = () => list.prepend(form(null));
$('#filter').addEventListener('input', view);
$('#sort').addEventListener('change', view);

async function load() { data = await allWords(); view(); }
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.vocab) { data = ch.vocab.newValue || {}; view(); } });
load();
