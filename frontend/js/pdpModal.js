// Replaces native alert()/confirm() with a styled modal matching PDP's UI
// (no "localhost:3001 says" browser chrome). Call sites are unaffected except
// where a message opts into the "don't show again" checkbox via
// alertDismissible(message, storageKey).
(function () {
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function openModal({ message, okLabel, cancelLabel, showCheckbox }) {
    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'pdp-modal-overlay';
      overlay.innerHTML = `
        <div class="pdp-modal-card">
          <p class="pdp-modal-message">${escapeHtml(message)}</p>
          ${showCheckbox ? '<label class="pdp-modal-check"><input type="checkbox" class="pdp-modal-dismiss-check"> Jangan tampilkan lagi</label>' : ''}
          <div class="pdp-modal-actions">
            ${cancelLabel ? `<button type="button" class="btn btn-outline pdp-modal-cancel">${escapeHtml(cancelLabel)}</button>` : ''}
            <button type="button" class="btn btn-simpan pdp-modal-ok">${escapeHtml(okLabel)}</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);

      function close(result) {
        document.removeEventListener('keydown', onKeydown);
        overlay.remove();
        resolve(result);
      }

      function onKeydown(e) {
        if (e.key === 'Escape') close({ ok: false, dismiss: false });
      }

      const checkEl = overlay.querySelector('.pdp-modal-dismiss-check');
      overlay.querySelector('.pdp-modal-ok').addEventListener('click', () => {
        close({ ok: true, dismiss: !!(checkEl && checkEl.checked) });
      });
      const cancelBtn = overlay.querySelector('.pdp-modal-cancel');
      if (cancelBtn) cancelBtn.addEventListener('click', () => close({ ok: false, dismiss: false }));
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) close({ ok: false, dismiss: false });
      });
      document.addEventListener('keydown', onKeydown);
    });
  }

  window.alert = function (message) {
    openModal({ message: String(message), okLabel: 'OK' });
  };

  window.confirm = function (message) {
    return openModal({ message: String(message), okLabel: 'Ya', cancelLabel: 'Batal' }).then(r => r.ok);
  };

  window.alertDismissible = function (message, storageKey) {
    const key = `pdp-modal-dismiss:${storageKey}`;
    if (localStorage.getItem(key) === '1') return Promise.resolve();
    return openModal({ message: String(message), okLabel: 'OK', showCheckbox: true }).then((r) => {
      if (r.dismiss) localStorage.setItem(key, '1');
    });
  };
})();
