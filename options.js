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
const $ = (id) => document.getElementById(id);

chrome.storage.local.get([...Object.keys(DEFAULTS), 'autoplay']).then((s) => {
  $('autoplay').checked = !!s.autoplay;
  const v = { ...DEFAULTS, ...s };
  $('srcEn').value = v.srcEn;
  $('srcVi').value = v.srcVi;
});

$('save').addEventListener('click', async () => {
  const data = { autoplay: $('autoplay').checked, srcEn: $('srcEn').value.trim(), srcVi: $('srcVi').value.trim() };
  const origins = [];
  const urls = (data.srcEn + '\n' + data.srcVi).split('\n').map((x) => x.trim()).filter(Boolean);
  for (const u of urls) {
    try { origins.push(new URL(u.replace(/\{q_?\}/g, 'x')).origin + '/*'); }
    catch { $('msg').style.color = '#dc2626'; $('msg').textContent = 'URL không hợp lệ'; return; }
  }
  try { await chrome.permissions.request({ origins: [...new Set(origins)] }); } catch {}
  await chrome.storage.local.set(data);
  $('msg').style.color = '#16a34a';
  $('msg').textContent = 'Đã lưu';
  setTimeout(() => ($('msg').textContent = ''), 1500);
});
