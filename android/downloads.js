// Only the APK loads this adapter. Keep the export in the page until Android
// has a destination, then send one bounded chunk per acknowledgement.
(() => {
  'use strict';
  Object.defineProperty(navigator, 'standalone', { value: true });
  let port, pending;
  const originalClick = HTMLAnchorElement.prototype.click;
  function save(anchor) {
    if (!anchor.hasAttribute('download') || !anchor.href.startsWith('blob:')) return false;
    if (!port || pending) {
      alert('Please wait for MotionFlow to finish the current operation.');
      return true;
    }
    // Fetch now because the editor may revoke the URL immediately after click().
    pending = { data: fetch(anchor.href).then(r => r.blob()).catch(() => null), offset: 0 };
    port.postMessage('save:' + (anchor.download || 'MotionFlow'));
    return true;
  }
  HTMLAnchorElement.prototype.click = function () {
    if (!save(this)) originalClick.call(this);
  };
  document.addEventListener('click', event => {
    const a = event.target.closest?.('a[download]');
    if (a && !event.defaultPrevented && save(a)) event.preventDefault();
  });
  window.addEventListener('message', event => {
    if (port || event.data !== 'motionflow-save' || !event.ports[0]) return;
    port = event.ports[0];
    port.onmessage = async ({data}) => {
      if (data !== 'next') { pending = null; return; }
      try {
        const {data: source, offset} = pending;
        const blob = await source;
        if (!blob || !blob.size) throw Error('Missing export');
        if (offset >= blob.size) { port.postMessage('end'); return; }
        const part = blob.slice(offset, offset + 192 * 1024);
        const reader = new FileReader();
        reader.onload = () => {
          pending.offset += part.size;
          port.postMessage('chunk:' + reader.result.split(',')[1]);
        };
        reader.onerror = () => port.postMessage('error');
        reader.readAsDataURL(part);
      } catch (_) { port.postMessage('error'); }
    };
  });
})();
