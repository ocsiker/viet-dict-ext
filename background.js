// VimDict – service worker.
// Phím tắt -> chèn hộp tra từ (iframe) vào tab hiện tại.
// Nếu trang không cho chèn (vivaldi://, web store, CSP chặn iframe...) -> mở cửa sổ popup nhỏ.

const UI = chrome.runtime.getURL('ui.html');

function toggleOverlay(uiUrl) {
  const ID = '__vimdict_overlay__';
  const old = document.getElementById(ID);
  if (old) {
    const fr = old.querySelector('iframe');
    if (!fr) { old.remove(); return 'closed'; }
    // Hỏi iframe xem nó có đang giữ focus không: có -> đóng; mất focus (vừa chuyển tab quay lại...) -> lấy lại focus
    return new Promise((resolve) => {
      let done = false;
      const finish = (focused) => {
        if (done) return;
        done = true;
        removeEventListener('message', onReply);
        if (focused) { old.remove(); resolve('closed'); return; }
        fr.focus();
        try { fr.contentWindow.postMessage({ vd: 'focus' }, '*'); } catch {}
        resolve('refocused');
      };
      const onReply = (e) => {
        if (e.source === fr.contentWindow && e.data && e.data.vd === 'probe-reply') finish(!!e.data.focused);
      };
      addEventListener('message', onReply);
      try { fr.contentWindow.postMessage({ vd: 'probe' }, '*'); } catch { finish(false); }
      setTimeout(() => finish(false), 400);
    });
  }

  const sel = (window.getSelection() || '').toString().trim().replace(/\s+/g, ' ').slice(0, 120);

  const host = document.createElement('div');
  host.id = ID;
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.25);';

  const f = document.createElement('iframe');
  f.setAttribute('allow', 'autoplay; clipboard-write');
  f.src = uiUrl + '#q=' + encodeURIComponent(sel);
  f.style.cssText = [
    'position:absolute', 'top:7vh', 'left:50%', 'transform:translateX(-50%)',
    'width:min(780px,94vw)', 'height:82vh', 'border:0', 'border-radius:12px',
    'box-shadow:0 20px 60px rgba(0,0,0,.45)', 'color-scheme:normal', 'background:transparent'
  ].join(';');
  host.appendChild(f);
  host.addEventListener('mousedown', (e) => { if (e.target === host) host.remove(); });

  let ready = false;
  const onMsg = (e) => {
    if (!host.isConnected) { removeEventListener('message', onMsg); return; }
    if (e.source !== f.contentWindow || !e.data) return;
    if (e.data.vd === 'ready') ready = true;
    if (e.data.vd === 'close') { host.remove(); removeEventListener('message', onMsg); }
  };
  addEventListener('message', onMsg);

  // Quay lại tab / cửa sổ -> trả focus về hộp tra từ
  const refocus = () => {
    if (!host.isConnected) {
      removeEventListener('focus', refocus);
      document.removeEventListener('visibilitychange', onVis);
      return;
    }
    [0, 60, 250].forEach((ms) => setTimeout(() => {
      if (!host.isConnected) return;
      f.focus();
      try { f.contentWindow.postMessage({ vd: 'focus' }, '*'); } catch {}
    }, ms));
  };
  const onVis = () => { if (document.visibilityState === 'visible') refocus(); };
  addEventListener('focus', refocus);
  document.addEventListener('visibilitychange', onVis);

  (document.body || document.documentElement).appendChild(host);

  // Trang chặn iframe (CSP) -> chuyển sang cửa sổ riêng
  setTimeout(() => {
    if (!ready && host.isConnected) {
      host.remove();
      removeEventListener('message', onMsg);
      chrome.runtime.sendMessage({ type: 'open-window', q: sel });
    }
  }, 1500);
  return 'opened';
}

async function openWindow(q = '') {
  const url = UI + '#win=1&q=' + encodeURIComponent(q);
  await chrome.windows.create({ url, type: 'popup', width: 760, height: 680, focused: true });
}

async function activate(tab) {
  if (!tab || !tab.id) return openWindow();
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: toggleOverlay,
      args: [UI]
    });
  } catch (err) {
    // chrome://, vivaldi://, store pages, file:// chưa cấp quyền...
    await openWindow();
  }
}

chrome.commands.onCommand.addListener(async (cmd) => {
  if (cmd !== 'toggle-dict') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activate(tab);
});

// "_execute_action" (khi không có popup) và click vào icon -> cửa sổ nhỏ
chrome.action.onClicked.addListener(async (tab) => {
  activate(tab);
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'open-window') openWindow(msg.q || '');
});
