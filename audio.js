// Lấy file phát âm chắc chắn nhất có thể:
//  1) bộ nhớ đệm (Cache API, còn nguyên sau khi tắt trình duyệt)
//  2) các file ứng viên theo thứ tự: Longman → dictionaryapi.dev → Youdao → Google Translate
//  mỗi file tải tối đa 6 giây, kiểm tra đúng là âm thanh, thành công thì lưu đệm.
// Trả về { blob, src } hoặc ném lỗi kèm lý do từng nguồn.

const CACHE = 'vimdict-audio-v1';
const TIMEOUT = 6000;
const inflight = new Map();

const norm = (w) => w.trim().toLowerCase().replace(/\s+/g, ' ');
const keyUrl = (word, label) => `https://vimdict.cache/audio/${label}/${encodeURIComponent(norm(word))}`;

/** Nguồn dự phòng không phụ thuộc trang từ điển: luôn có cho mọi từ/cụm từ tiếng Anh. */
export function fallbackCandidates(word, label) {
  const q = encodeURIComponent(norm(word).slice(0, 100));
  const uk = label === 'UK';
  const single = /^[a-z]+$/.test(norm(word));
  const gdict = single ? [{ src: 'Google Dictionary', url: `https://ssl.gstatic.com/dictionary/static/sounds/20200429/${norm(word)}--_${uk ? 'gb' : 'us'}_1.mp3` }] : [];
  return [
    ...gdict,
    { src: 'Youdao', url: `https://dict.youdao.com/dictvoice?audio=${q}&type=${uk ? 1 : 2}` },
    { src: 'Google', url: `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${uk ? 'en-GB' : 'en-US'}&q=${q}` }
  ];
}

// Kiểm tra trình duyệt thật sự giải mã được file (tránh file hỏng/định dạng lạ làm mất tiếng).
function decodable(blob) {
  return new Promise((resolve, reject) => {
    const a = new Audio();
    const u = URL.createObjectURL(blob);
    const done = (err) => { clearTimeout(t); a.removeAttribute('src'); URL.revokeObjectURL(u); err ? reject(new Error(err)) : resolve(); };
    const t = setTimeout(() => done('không giải mã được (quá hạn)'), 4000);
    a.preload = 'metadata';
    a.onloadedmetadata = () => done();
    a.onerror = () => done('không giải mã được file');
    a.src = u;
  });
}

async function fetchAudio(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, { credentials: 'omit', signal: ctrl.signal, cache: 'force-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const blob = await res.blob();
    const type = (blob.type || res.headers.get('content-type') || '').toLowerCase();
    if (/text|html|json/.test(type)) throw new Error('không phải file âm thanh');
    if (blob.size < 400) throw new Error('file rỗng');
    await decodable(blob);
    return blob;
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? 'quá 6 giây' : (e.message || String(e)));
  } finally { clearTimeout(timer); }
}

export async function cached(word, label) {
  try {
    const c = await caches.open(CACHE);
    const r = await c.match(keyUrl(word, label));
    if (!r) return null;
    return { blob: await r.blob(), src: r.headers.get('x-src') || 'đệm', cached: true };
  } catch { return null; }
}

async function store(word, label, blob, src) {
  try {
    const c = await caches.open(CACHE);
    await c.put(keyUrl(word, label), new Response(blob, { headers: { 'content-type': blob.type || 'audio/mpeg', 'x-src': src } }));
  } catch { /* bộ nhớ đệm không bắt buộc */ }
}

/**
 * candidates: [{src, url}] theo thứ tự ưu tiên (chưa gồm nguồn dự phòng).
 * Gọi cùng lúc nhiều lần cho cùng từ + giọng thì dùng chung một lần tải.
 */
export function getAudio(word, label, candidates = []) {
  const k = label + '\u0000' + norm(word) + '\u0000' + candidates.map((c) => c.url).join('\u0001');
  if (inflight.has(k)) return inflight.get(k);
  const p = (async () => {
    const hit = await cached(word, label);
    if (hit) return hit;
    const list = [...candidates, ...fallbackCandidates(word, label)];
    const seen = new Set();
    const errors = [];
    for (const c of list) {
      if (!c.url || seen.has(c.url)) continue;
      seen.add(c.url);
      try {
        const blob = await fetchAudio(c.url);
        await store(word, label, blob, c.src);
        return { blob, src: c.src };
      } catch (e) {
        errors.push(c.src + ': ' + e.message);
      }
    }
    throw new Error(errors.join(' | ') || 'không có nguồn');
  })();
  inflight.set(k, p);
  p.finally(() => inflight.delete(k));
  return p;
}

export async function clearAudioCache() {
  try { return await caches.delete(CACHE); } catch { return false; }
}

export async function audioCacheCount() {
  try { return (await (await caches.open(CACHE)).keys()).length; } catch { return 0; }
}
