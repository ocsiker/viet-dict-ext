// Các nguồn tra cứu. Mỗi nguồn trả về { items: [...], url } hoặc ném lỗi.
// item = { type: 'head'|'sense'|'term'|'text'|'suggest', head, pron, pos, text, examples[], search }

export const SOURCES = [
  { id: 'vi',    label: 'Anh–Việt' },
  { id: 'ldoce', label: 'Longman' },
  { id: 'syn',   label: 'Đồng nghĩa' }
];

// Mỗi dòng một nguồn, thử lần lượt cho tới khi có kết quả.
const DEFAULTS = {
  srcEn: [
    'https://vdict.com/{q},1,0,0.html',
    'https://tratu.coviet.vn/hoc-tieng-anh/tu-dien/lac-viet/A-V/{q}.html',
    'https://tratu.soha.vn/dict/en_vn/{q}',
    'https://vtudien.com/anh-viet/dictionary/nghia-cua-tu-{q}',
    'https://vi.wiktionary.org/w/api.php?action=parse&page={q}&prop=text&format=json&redirects=1&origin=*'
  ].join('\n'),
  srcVi: [
    'https://vdict.com/{q},2,0,0.html',
    'https://tratu.coviet.vn/hoc-tieng-anh/tu-dien/lac-viet/V-A/{q}.html',
    'https://tratu.soha.vn/dict/vn_en/{q_}',
    'https://vtudien.com/viet-anh/dictionary/nghia-cua-tu-{q}'
  ].join('\n'),
};

const VI_CHARS = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;

const clean = (t) => (t || '').replace(/\s+/g, ' ').trim();
const strip = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** Phân tích truy vấn: tiền tố "vi:" / "en:" ép ngôn ngữ. */
export function parseQuery(raw) {
  let q = raw.trim();
  let lang = null;
  const m = q.match(/^(vi|en):\s*(.*)$/i);
  if (m) { lang = m[1].toLowerCase(); q = m[2].trim(); }
  if (!lang) lang = VI_CHARS.test(q) ? 'vi' : 'en';
  return { q, lang };
}

async function getSettings() {
  try {
    const s = await chrome.storage.local.get(['srcEn', 'srcVi', 'migVdict']);
    // Người dùng đã lưu Options từ bản cũ -> chèn vdict.com lên đầu danh sách (một lần)
    if (!s.migVdict && (s.srcEn || s.srcVi)) {
      const add = (cur, tpl) => (cur && !cur.includes('vdict.com') ? tpl + '\n' + cur : cur);
      if (s.srcEn) s.srcEn = add(s.srcEn, 'https://vdict.com/{q},1,0,0.html');
      if (s.srcVi) s.srcVi = add(s.srcVi, 'https://vdict.com/{q},2,0,0.html');
      await chrome.storage.local.set({ srcEn: s.srcEn, srcVi: s.srcVi, migVdict: true });
    }
    return { ...DEFAULTS, ...s };
  } catch { return { ...DEFAULTS }; }
}

async function fetchDoc(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(url, { credentials: 'omit', signal: ctrl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    let html = await res.text();
    let shown = res.url || url;
    if (html.trimStart().startsWith('{')) {            // MediaWiki API
      const j = JSON.parse(html);
      if (j.error) throw new Error(j.error.info || 'Không có mục này');
      html = (j.parse && j.parse.text && j.parse.text['*']) || '';
      const u = new URL(url);
      shown = u.origin + '/wiki/' + encodeURIComponent(u.searchParams.get('page') || '');
    }
    return { doc: new DOMParser().parseFromString(html, 'text/html'), url: shown };
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Hết thời gian chờ (10s)');
    throw e;
  } finally { clearTimeout(timer); }
}

/* ------------------------------------------------------------------ */
/* Longman (LDOCE)                                                     */
/* ------------------------------------------------------------------ */
// Longman: <span class="speaker brefile|amefile" data-src-mp3="…/breProns/….mp3">
// Lấy mp3 đầu tiên của mỗi giọng (UK/US), nhận diện qua class, URL hoặc title.
function collectLongmanAudio(doc, audio) {
  doc.querySelectorAll('[data-src-mp3], [data-src-ogg], audio source[src], audio[src]').forEach((n) => {
    const u = n.getAttribute('data-src-mp3') || n.getAttribute('data-src-ogg') || n.getAttribute('src');
    if (!u) return;
    const tag = (n.className || '') + ' ' + u + ' ' + (n.getAttribute('title') || '');
    const label = /amefile|ameprons|american|\/ame\//i.test(tag) ? 'US' : /brefile|breprons|british|\/bre\//i.test(tag) ? 'UK' : null;
    if (!label || audio.some((a) => a.label === label)) return;
    audio.push({ url: new URL(u, 'https://www.ldoceonline.com').href, label });
  });
}

async function longman(q, lang) {
  if (lang === 'vi') return { items: [{ type: 'text', text: 'Longman chỉ tra từ tiếng Anh.' }], empty: true };

  const { doc, url } = await ldocePage(q);
  const items = [];
  const audio = [];
  let ipa = '';
  let senses = 0;

  doc.querySelectorAll('.dictentry').forEach((entry) => {
    const head = entry.querySelector('.Head');
    if (!head || !entry.querySelector('.Sense')) return;

    const hw = clean((head.querySelector('.HWD') || {}).textContent);
    if (!hw) return;
    const pron = clean((head.querySelector('.PronCodes') || {}).textContent);
    const pos = clean((head.querySelector('.POS') || {}).textContent);
    const gram = clean((head.querySelector('.GRAM') || {}).textContent);
    items.push({ type: 'head', head: hw, pron, pos: [pos, gram].filter(Boolean).join(' · ') });
    if (!ipa && pron) ipa = pron.split(/\s*\$\s*/)[0];

    entry.querySelectorAll('.Sense').forEach((s) => {
      if (senses >= 40) return;
      const def = clean((s.querySelector('.DEF') || {}).textContent);
      if (!def) return;
      const sign = clean((s.querySelector('.SIGNPOST') || {}).textContent);
      const g = clean((s.querySelector(':scope > .GRAM') || {}).textContent);
      const examples = [...s.querySelectorAll(':scope > .EXAMPLE')].slice(0, 2).map((x) => clean(x.textContent));
      items.push({ type: 'sense', pos: [sign, g].filter(Boolean).join(' · '), text: def, examples });
      senses++;

      s.querySelectorAll(':scope > .Subsense').forEach((sub) => {
        const d = clean((sub.querySelector('.DEF') || {}).textContent);
        if (!d) return;
        const ex = [...sub.querySelectorAll('.EXAMPLE')].slice(0, 1).map((x) => clean(x.textContent));
        items.push({ type: 'sense', pos: '↳', text: d, examples: ex });
      });
    });
  });

  collectLongmanAudio(doc, audio);

  if (!items.length) {
    // Có thể là trang gợi ý
    const seen = new Set();
    const sugg = [];
    doc.querySelectorAll('a[href*="/dictionary/"]').forEach((a) => {
      const t = clean(a.textContent);
      if (t && t.length < 40 && !seen.has(t.toLowerCase()) && sugg.length < 10) { seen.add(t.toLowerCase()); sugg.push(t); }
    });
    if (sugg.length) {
      items.push({ type: 'text', text: 'Không có mục chính xác. Gợi ý (Enter để tra):' });
      sugg.forEach((t) => items.push({ type: 'suggest', text: t, search: t }));
    }
    return { items, url, empty: !items.length };
  }
  return { items, url, ipa, audio };
}

/* ------------------------------------------------------------------ */
/* IPA + âm thanh dự phòng (dictionaryapi.dev)                         */
/* ------------------------------------------------------------------ */
export async function getPron(q) {
  const w = q.trim();
  if (!/^[a-z][a-z' -]*$/i.test(w)) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(w), { signal: ctrl.signal });
    if (!res.ok) return null;
    const j = await res.json();
    const ipa = [];
    const audio = [];
    for (const e of j) {
      if (e.phonetic && !ipa.includes(e.phonetic)) ipa.push(e.phonetic);
      for (const p of e.phonetics || []) {
        if (p.text && !ipa.includes(p.text)) ipa.push(p.text);
        if (p.audio && !audio.some((a) => a.url === p.audio)) {
          audio.push({ url: p.audio, label: /-us\./i.test(p.audio) ? 'US' : /-uk\./i.test(p.audio) ? 'UK' : /-au\./i.test(p.audio) ? 'AU' : 'Audio' });
        }
      }
    }
    return { ipa: ipa.slice(0, 3), audio };
  } catch { return null; }
  finally { clearTimeout(timer); }
}

/* ------------------------------------------------------------------ */
/* Từ điển Anh–Việt / Việt–Anh (trang web, URL cấu hình trong Options) */
/* ------------------------------------------------------------------ */
async function viDictOne(tpl, q) {
  const url = tpl.replace('{q_}', encodeURIComponent(q.replace(/\s+/g, '_'))).replace('{q}', encodeURIComponent(q));
  const { doc, url: finalUrl } = await fetchDoc(url);

  doc.querySelectorAll('script,style,nav,header,footer,form,iframe,noscript,.ads,[class*="advert"],.mw-editsection,.toc,#toc,table.navbox').forEach((n) => n.remove());
  const root = doc.querySelector('#result-contents, #content-3, #content-5, #show-alter, #partofspeech, #bodyContent, .mw-parser-output, #content, article, main') || doc.body;

  // Mỗi phần tử khối chỉ lấy phần chữ "của riêng nó" (bỏ qua khối con),
  // để một mục nghĩa chứa danh sách ví dụ lồng bên trong vẫn được lấy.
  const BLOCK = new Set(['UL', 'OL', 'LI', 'P', 'DIV', 'TABLE', 'TBODY', 'TR', 'TD', 'TH', 'DL', 'DT', 'DD', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'SECTION', 'ARTICLE', 'BR', 'HR']);
  const ownText = (n) => {
    let t = '';
    n.childNodes.forEach((c) => {
      if (c.nodeType === 3) t += c.textContent;
      else if (c.nodeType === 1 && !BLOCK.has(c.tagName)) t += ' ' + c.textContent + ' ';
    });
    return clean(t);
  };
  const isExample = (n) => {
    for (let p = n, i = 0; p && p !== root && i < 4; p = p.parentElement, i++) {
      if (/exam|vidu|(^|[\s_-])ex([\s_-]|$)/i.test(p.className || '')) return true;
    }
    return false;
  };

  const items = [];
  const seen = new Set();
  root.querySelectorAll('h1,h2,h3,h4,h5,h6,li,p,dt,dd,div,td').forEach((n) => {
    const text = ownText(n);
    if (text.length < 2 || text.length > 600) return;
    if (/^(đăng nhập|đăng ký|tìm kiếm|menu|share|chia sẻ|copyright|trang chủ|liên hệ)/i.test(text)) return;
    const ex = isExample(n);
    const key = (ex ? 'e:' : 'm:') + text;
    if (seen.has(key)) return;
    seen.add(key);
    if (/^H[1-6]$/.test(n.tagName)) { items.push({ type: 'head', head: text }); return; }
    const prev = items[items.length - 1];
    if (ex && prev && prev.type === 'sense') (prev.examples = prev.examples || []).push(text);
    else items.push({ type: 'sense', text });
  });
  const out = items.filter((it, i) => !(it.type === 'head' && (!items[i + 1] || items[i + 1].type === 'head')));
  return { items: out.slice(0, 80), url: finalUrl };
}

async function viDict(q, lang) {
  const s = await getSettings();
  const list = (lang === 'vi' ? s.srcVi : s.srcEn).split('\n').map((x) => x.trim()).filter(Boolean);
  const errors = [];
  for (const tpl of list) {
    const host = new URL(tpl.replace(/\{q_?\}/g, 'x')).hostname;
    try {
      const r = await viDictOne(tpl, q);
      if (r.items.length >= 2) {
        r.items.unshift({ type: 'text', text: 'Nguồn: ' + host });
        return r;
      }
      errors.push(host + ': không có kết quả');
    } catch (e) {
      errors.push(host + ': ' + ((e && e.message) || e));
    }
  }
  if (errors.every((e) => /không có kết quả|Không có mục/.test(e))) return { items: [], empty: true };
  throw new Error('Mọi nguồn đều lỗi — ' + errors.join(' | '));
}

/* ------------------------------------------------------------------ */
/* Đồng nghĩa / phân tích nghĩa (từ chính trang Longman)               */
/* ------------------------------------------------------------------ */
// Longman Language Activator không có bản web công khai. Phần tương đương nằm ngay trong trang LDOCE online:
// hộp Thesaurus (nhóm từ đồng nghĩa + phân biệt cách dùng), SYN/OPP theo từng nghĩa, Collocations, Word family.
const pageCache = new Map();
function ldocePage(q) {
  const key = q.toLowerCase();
  if (!pageCache.has(key)) {
    const p = fetchDoc('https://www.ldoceonline.com/search/english/direct/?q=' + encodeURIComponent(q));
    p.catch(() => pageCache.delete(key));
    pageCache.set(key, p);
  }
  return pageCache.get(key);
}

const BLOCK_TAGS = new Set(['UL', 'OL', 'LI', 'P', 'DIV', 'TABLE', 'TBODY', 'TR', 'TD', 'TH', 'DL', 'DT', 'DD', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'SECTION', 'ARTICLE', 'BR', 'HR']);
function ownText(n) {
  let t = '';
  n.childNodes.forEach((c) => {
    if (c.nodeType === 3) t += c.textContent;
    else if (c.nodeType === 1 && !BLOCK_TAGS.has(c.tagName)) t += ' ' + c.textContent + ' ';
  });
  return clean(t);
}

// Lấy các dòng chữ trong một hộp (mỗi khối một dòng).
function boxLines(root) {
  const out = [];
  const seen = new Set();
  const nodes = [root, ...root.querySelectorAll('h1,h2,h3,h4,h5,h6,li,p,dt,dd,div,td')];
  nodes.forEach((n) => {
    const t = ownText(n);
    if (t.length < 2 || t.length > 600 || seen.has(t)) return;
    seen.add(t);
    out.push(t);
  });
  if (!out.length) {
    const t = spacedText(root);
    if (t) out.push(t.slice(0, 800));
  }
  return out;
}

// Nối chữ của mọi node, chèn khoảng trắng giữa các phần tử (textContent làm dính chữ lại với nhau).
function spacedText(root) {
  const parts = [];
  const w = root.ownerDocument.createTreeWalker(root, 4 /* SHOW_TEXT */);
  let n, lastParent = null;
  while ((n = w.nextNode())) {
    const t = n.textContent;
    if (!t.trim()) continue;
    if (n.parentNode !== lastParent && parts.length) parts.push(' ');
    parts.push(t);
    lastParent = n.parentNode;
  }
  return clean(parts.join('')).replace(/\s+([,.;:!?)\]])/g, '$1').replace(/([(\[])\s+/g, '$1');
}

// Các đoạn chữ của một hộp, kèm "loại" suy ra từ class của phần tử cha.
function segments(root) {
  const out = [];
  const w = root.ownerDocument.createTreeWalker(root, 4);
  let n;
  while ((n = w.nextNode())) {
    const text = clean(n.textContent);
    if (!text) continue;
    let cls = '';
    for (let p = n.parentElement; p && p !== root.parentElement; p = p.parentElement) cls += ' ' + (p.className || '');
    let kind = 'other';
    if (/(^|\s)(EXAMPLE|exa)\w*/i.test(cls)) kind = 'ex';
    else if (/(^|\s)DEF(\s|$)|definition/i.test(cls)) kind = 'def';
    else if (/REGISTERLAB|LEVEL|GEO|FREQ|LABEL/i.test(cls)) kind = 'label';
    if (/^[\s,;·|/•■▪\-–:]+$/.test(text)) continue;             // dấu phân cách đứng riêng
    const hdr = /(^|[\s_-])(pos|title|head\w*|gram|group|subhead\w*|section\w*)([\s_-]|$)/i.test(cls)
      || /^[A-Z][A-Z\s/&-]{2,24}:?$/.test(text)
      || /^(nouns?|verbs?|adjectives?|adverbs?|prepositions?|phrases?|conjunctions?|pronouns?|interjections?)\s*:?$/i.test(text);
    out.push({ text, kind, hdr });
  }
  return out;
}

// Hộp Collocations / Word family: tiêu đề nhóm (noun, verb, ADJECTIVE…) + các mục; mục ngắn thì gộp một dòng.
function listBoxItems(box) {
  const segs = segments(box).filter((g) => !/^(collocations?|word family|thesaurus)$/i.test(g.text));
  if (!segs.length) return null;
  const groups = [];
  let cur = { hdr: '', items: [] };
  const flush = () => { if (cur.items.length) groups.push(cur); };
  for (const g of segs) {
    if (g.hdr && g.kind !== 'ex') { flush(); cur = { hdr: g.text.replace(/:$/, ''), items: [] }; }
    else if (g.kind === 'ex') {
      const last = cur.items[cur.items.length - 1];
      if (last) last.ex.push(g.text); else cur.items.push({ text: g.text, ex: [] });
    } else cur.items.push({ text: g.text, ex: [] });
  }
  flush();
  const out = [];
  for (const gr of groups) {
    const plain = gr.items.every((i) => !i.ex.length && i.text.split(/\s+/).length <= 4);
    if (plain) out.push({ type: 'sense', pos: gr.hdr, text: gr.items.map((i) => i.text).join(' · ') });
    else gr.items.forEach((i, k) => out.push({ type: 'sense', pos: k === 0 ? gr.hdr : '', text: i.text, examples: i.ex }));
  }
  return out.length ? out : null;
}

// Hộp Thesaurus: mỗi mục = từ khóa [(biến thể)] [nhãn: informal…] + định nghĩa + ví dụ.
function thesaurusEntries(box) {
  const segs = segments(box).filter((g) => !/^thesaurus$/i.test(g.text));
  if (!segs.some((g) => g.kind === 'def')) return null;           // không nhận diện được -> để bên ngoài xử lý
  const entries = [];
  let cur = null;
  const fresh = () => ({ head: [], label: [], def: '', ex: [] });
  for (const g of segs) {
    if (g.kind === 'other' || g.kind === 'label') {
      if (cur && (cur.def || cur.ex.length)) { entries.push(cur); cur = null; }
      cur = cur || fresh();
      (g.kind === 'other' ? cur.head : cur.label).push(g.text);
    } else if (g.kind === 'def') {
      cur = cur || fresh();
      cur.def += (cur.def ? ' ' : '') + g.text;
    } else if (cur) cur.ex.push(g.text);
  }
  if (cur) entries.push(cur);
  return entries.map((e) => {
    let head = (e.head[0] || '').trim();
    const extra = e.head.slice(1);
    const m = head.match(/^([^(]+?)\s*(\(.*)$/);              // "sip (also take a sip)" nằm chung một đoạn
    if (m) { head = m[1]; extra.unshift(m[2]); }
    return { type: 'term', head, pron: [...extra, ...e.label].join(' '), text: e.def, examples: e.ex };
  }).filter((e) => e.head || e.text);
}

const BOXES = [
  { sel: '.ThesBox, .thesbox, [class~="Thesaurus"], [class*="ThesBox"]', label: 'THESAURUS', note: 'nhóm từ đồng nghĩa · phân biệt cách dùng', thes: true },
  { sel: '.ColloBox, .collobox, [class*="ColloBox"]', label: 'COLLOCATIONS', note: 'cụm từ hay đi cùng' },
  { sel: '.wordfams, [class*="wordfam"]', label: 'WORD FAMILY', note: 'họ từ' }
];

async function synonyms(q, lang) {
  if (lang === 'vi') return { items: [{ type: 'text', text: 'Mục này lấy từ Longman nên chỉ tra từ tiếng Anh.' }], empty: true };
  const { doc, url } = await ldocePage(q);
  const items = [];

  // 1) SYN / OPP theo từng nghĩa
  const rel = [];
  doc.querySelectorAll('.dictentry .Sense').forEach((s) => {
    const marks = [...s.querySelectorAll(':scope > .SYN, :scope > .OPP, :scope > .RELATEDWD')].map((n) => clean(n.textContent)).filter(Boolean);
    if (!marks.length) return;
    const def = clean((s.querySelector('.DEF') || {}).textContent);
    const sign = clean((s.querySelector('.SIGNPOST') || {}).textContent);
    rel.push({ type: 'sense', pos: sign, text: def || '(nghĩa)', examples: marks });
  });
  if (rel.length) items.push({ type: 'head', head: 'SYNONYMS / OPPOSITES', pos: 'đồng nghĩa · trái nghĩa theo từng nghĩa' }, ...rel.slice(0, 30));

  // 2) Các hộp Thesaurus / Collocations / Word family
  const done = new Set();
  for (const box of BOXES) {
    const all = [...doc.querySelectorAll(box.sel)];
    const top = all.filter((n) => !all.some((m) => m !== n && m.contains(n)));
    for (const node of top) {
      const entries = box.thes ? thesaurusEntries(node) : null;
      if (entries && entries.length) {
        items.push({ type: 'head', head: box.label, pos: box.note });
        entries.slice(0, 40).forEach((e) => items.push(e));
        continue;
      }
      const grouped = box.thes ? null : listBoxItems(node);
      if (grouped) {
        items.push({ type: 'head', head: box.label, pos: box.note });
        grouped.slice(0, 60).forEach((e) => items.push(e));
        continue;
      }
      const lines = boxLines(node).filter((t) => !done.has(t));
      if (!lines.length) continue;
      lines.forEach((t) => done.add(t));
      items.push({ type: 'head', head: box.label, pos: box.note });
      lines.slice(0, 60).forEach((t) => items.push({ type: 'sense', text: t }));
    }
  }

  if (!items.length) {
    return { items: [{ type: 'text', text: 'Longman không có mục đồng nghĩa / Thesaurus cho "' + q + '". Nhấn o để mở trang gốc.' }], url, empty: true };
  }
  return { items, url };
}

/* ------------------------------------------------------------------ */
const cache = new Map();
const impl = { vi: viDict, ldoce: longman, syn: synonyms };

export async function lookup(id, raw) {
  const { q, lang } = parseQuery(raw);
  if (!q) return { items: [], empty: true };
  const key = id + '\u0000' + lang + '\u0000' + q.toLowerCase();
  if (cache.has(key)) return cache.get(key);
  const r = await impl[id](q, lang);
  if (r.items && r.items.length) cache.set(key, r);
  return r;
}
