// Global 5MB cap for every <input type="file"> in the app. A capture-phase
// listener on document runs before any per-field onchange handler, so an
// oversized file is rejected (input cleared, handler never fires) without
// each upload site needing its own check. The backend enforces the same
// limit (backend/lib/uploadSafety.js MAX_UPLOAD_BYTES); keep them in sync.
(function () {
  const MAX_UPLOAD_MB = 5;
  const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
  window.PDP_MAX_UPLOAD_BYTES = MAX_UPLOAD_BYTES;

  document.addEventListener('change', (e) => {
    const input = e.target;
    if (!(input instanceof HTMLInputElement) || input.type !== 'file' || !input.files) return;
    const tooBig = Array.from(input.files).find(f => f.size > MAX_UPLOAD_BYTES);
    if (!tooBig) return;
    e.stopImmediatePropagation();
    input.value = '';
    alert(`Ukuran file "${tooBig.name}" melebihi batas ${MAX_UPLOAD_MB}MB.`);
  }, true);
})();
