// Backend origin for API calls. Empty string = same-origin (local dev,
// or any deploy where frontend + backend still share one host).
// Production split: frontend served from galaxy..., backend from galaxy-be...
window.API_ORIGIN = (function () {
  const host = window.location.hostname;
  if (host === 'galaxy.primadermagaperkasa.com') {
    return 'https://galaxy-be.primadermagaperkasa.com';
  }
  return '';
})();
