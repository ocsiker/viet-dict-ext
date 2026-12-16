// Sổ từ vựng: lưu trong chrome.storage.local (khóa "vocab"), xuất/nhập thành file ở trang vocab.html.
// entry = { word, ipa, meanings:[], examples:[], note, created, updated }

const KEY = 'vocab';
const k = (w) => w.trim().toLowerCase();

export async function allWords() {
  const s = await chrome.storage.local.get(KEY);
  return s[KEY] || {};
}
export async function getWord(w) {
  return (await allWords())[k(w)] || null;
}
export async function putWord(e) {
  const all = await allWords();
  e.updated = Date.now();
  if (!e.created) e.created = e.updated;
  all[k(e.word)] = e;
  await chrome.storage.local.set({ [KEY]: all });
  return e;
}
export async function delWord(w) {
  const all = await allWords();
  delete all[k(w)];
  await chrome.storage.local.set({ [KEY]: all });
}
export async function replaceAll(obj) {
  await chrome.storage.local.set({ [KEY]: obj });
}
export function newEntry(word, ipa = '') {
  return { word: word.trim(), ipa, meanings: [], examples: [], note: '', created: Date.now(), updated: Date.now() };
}
export function addUnique(arr, v) {
  v = (v || '').trim();
  if (v && !arr.includes(v)) arr.push(v);
}
export const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
