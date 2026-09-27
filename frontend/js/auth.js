const AUTH_API_BASE = window.API_ORIGIN + '/api/auth';
const TOKEN_KEY = 'pdp_token';
let currentUser = null;

// Set only while a master account is drilled into a specific Shipper's read-only view.
let MASTER_VIEW_CUSTOMER_ID = null;

function scopedUrl(base) {
  if (!MASTER_VIEW_CUSTOMER_ID) return base;
  return base + (base.includes('?') ? '&' : '?') + 'customerId=' + MASTER_VIEW_CUSTOMER_ID;
}

function getToken() {
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
}

function setToken(token) {
  // Always persist to localStorage (not sessionStorage) so a session survives
  // being opened in a new tab, e.g. via the sidebar drag-to-new-tab feature.
  clearToken();
  localStorage.setItem(TOKEN_KEY, token);
}

function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
}

function withToken(url) {
  const token = getToken();
  if (!token) return url;
  return url + (url.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(token);
}

async function apiFetch(url, opts) {
  opts = opts || {};
  const headers = Object.assign({}, opts.headers);
  const token = getToken();
  if (token) headers.Authorization = 'Bearer ' + token;

  const res = await fetch(url, Object.assign({}, opts, { headers }));
  if (res.status === 401) {
    clearToken();
    renderLogin('Sesi berakhir, silakan login kembali.');
    throw new Error('unauthorized');
  }
  return res;
}

const PDP_VESSEL_IMG = 'img/pdp.jpg';
const PDP_LOGO_IMG = 'img/pdp-logo.png';
const GALAXY_LOGO_IMG = 'img/galaxy-logo.png';
const PDP_EYE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg>';

function authShell(bodyHtml) {
  return `<div class="auth-screen"><div class="pdp-plate">${bodyHtml}</div></div>`;
}

const PDP_TOPBAR = `
  <div class="pdp-topbar">
    <div class="pdp-topbar-galaxy"><img src="${GALAXY_LOGO_IMG}" alt="Galaxy"></div>
    <div class="pdp-topbar-divider"></div>
    <div class="pdp-topbar-pdp"><img src="${PDP_LOGO_IMG}" alt="PDP"></div>
  </div>
`;

function renderLogin(flash) {
  document.getElementById('appRoot').style.display = 'none';
  const flashHtml = flash ? `<div class="pdp-flash">${flash}</div>` : '';
  document.getElementById('authRoot').innerHTML = authShell(`
    <div class="pdp-hero">
      <img src="${PDP_VESSEL_IMG}" alt="MV Permata Borneo 1">
    </div>
    ${PDP_TOPBAR}
    <div class="pdp-body">
      <div class="pdp-head-row">
        <div>
          <h2>Masuk ke akun Anda</h2>
          <div class="pdp-sub">Prima Dermaga Perkasa — manajemen bongkar muat &amp; dokumen</div>
        </div>
      </div>
      ${flashHtml}
      <div class="pdp-error" id="loginError" style="display:none;"></div>
      <form onsubmit="return handleLogin(event)">
        <div class="pdp-grid-2" style="margin-bottom:18px">
          <div class="pdp-field"><span class="pdp-lbl">Email</span><input class="pdp-in" type="email" id="loginEmail" required autocomplete="username"></div>
          <div class="pdp-field"><span class="pdp-lbl">Password</span><input class="pdp-in" type="password" id="loginPassword" required autocomplete="current-password"></div>
        </div>
        <div class="pdp-row" style="margin-bottom:18px">
          <label class="pdp-check"><input type="checkbox" id="loginRemember"> Ingat saya</label>
          <div class="pdp-row-actions">
            <a class="pdp-link" href="#" onclick="alert('Hubungi admin untuk reset password.'); return false;">Lupa password?</a>
            <button type="submit" class="pdp-btn" id="loginSubmit">Masuk</button>
          </div>
        </div>
        <div class="pdp-footer">Belum punya akun? <a class="pdp-link" href="#" onclick="renderRegister(); return false;">Daftar</a></div>
      </form>
    </div>
  `);
}

function renderRegister() {
  document.getElementById('appRoot').style.display = 'none';
  document.getElementById('authRoot').innerHTML = authShell(`
    <div class="pdp-hero pdp-hero--compact">
      <img src="${PDP_VESSEL_IMG}" alt="MV Permata Borneo 1">
    </div>
    ${PDP_TOPBAR}
    <div class="pdp-body">
      <div class="pdp-head-row">
        <div>
          <h2>Buat akun baru</h2>
          <div class="pdp-sub">Daftar untuk mengakses sistem bongkar muat.</div>
        </div>
      </div>
      <div class="pdp-error" id="registerError" style="display:none;"></div>
      <form onsubmit="return handleRegister(event)">
        <div class="pdp-field" style="margin-bottom:18px">
          <span class="pdp-lbl">Nama lengkap</span>
          <input class="pdp-in" type="text" id="registerName" required autocomplete="name">
        </div>
        <div class="pdp-grid-2" style="margin-bottom:18px">
          <div class="pdp-field"><span class="pdp-lbl">Email kerja</span><input class="pdp-in" type="email" id="registerEmail" required autocomplete="username"></div>
          <div class="pdp-field">
            <span class="pdp-lbl">Password</span>
            <div class="pdp-pass-wrap">
              <input class="pdp-in" type="password" id="registerPassword" autocomplete="new-password">
              <button type="button" class="pdp-eye" onclick="toggleReveal('registerPassword', this)">${PDP_EYE_ICON}</button>
            </div>
          </div>
        </div>
        <label class="pdp-check" style="margin-bottom:18px"><input type="checkbox" id="registerTerms" required>Saya menyetujui ketentuan penggunaan sistem PDP.</label>
        <div class="pdp-footer">
          <span>Sudah punya akun? <a class="pdp-link" href="#" onclick="renderLogin(); return false;">Masuk</a></span>
          <button type="submit" class="pdp-btn" id="registerSubmit">Daftar</button>
        </div>
      </form>
    </div>
  `);
}

function toggleReveal(inputId, btn) {
  const input = document.getElementById(inputId);
  const showing = input.type === 'text';
  input.type = showing ? 'password' : 'text';
  btn.classList.toggle('revealed', !showing);
}

async function handleLogin(evt) {
  evt.preventDefault();
  const email = document.getElementById('loginEmail').value;
  const password = document.getElementById('loginPassword').value;
  const remember = document.getElementById('loginRemember').checked;
  const errEl = document.getElementById('loginError');
  const btn = document.getElementById('loginSubmit');
  errEl.style.display = 'none';
  btn.disabled = true;
  try {
    const res = await fetch(`${AUTH_API_BASE}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, remember }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Login gagal');
    setToken(data.token);
    currentUser = data.user;
    document.getElementById('userMenuEmail').textContent = data.user.email;
    document.getElementById('userMenuName').textContent = data.user.name || data.user.email;
    showApp();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.style.display = 'block';
  } finally {
    btn.disabled = false;
  }
  return false;
}

async function handleRegister(evt) {
  evt.preventDefault();
  const name = document.getElementById('registerName').value;
  const email = document.getElementById('registerEmail').value;
  const password = document.getElementById('registerPassword').value;
  const errEl = document.getElementById('registerError');
  const btn = document.getElementById('registerSubmit');
  errEl.style.display = 'none';
  btn.disabled = true;
  try {
    const res = await fetch(`${AUTH_API_BASE}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Registrasi gagal');
    renderLogin('Akun berhasil dibuat, silakan login.');
  } catch (err) {
    errEl.textContent = err.message;
    errEl.style.display = 'block';
  } finally {
    btn.disabled = false;
  }
  return false;
}

function logout() {
  clearToken();
  currentUser = null;
  document.getElementById('userMenu').classList.remove('open');
  renderLogin('Anda telah logout.');
}

function toggleUserMenu() {
  document.getElementById('userMenu').classList.toggle('open');
}

document.addEventListener('click', (e) => {
  const wrap = document.querySelector('.sidebar-user-wrap');
  if (wrap && !wrap.contains(e.target)) {
    document.getElementById('userMenu')?.classList.remove('open');
  }
});

function openChangePassword() {
  document.getElementById('userMenu').classList.remove('open');
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'changePwOverlay';
  overlay.innerHTML = `
    <div class="modal-card">
      <h2>Ubah Password</h2>
      <div class="auth-error" id="changePwError" style="display:none;"></div>
      <form onsubmit="return handleChangePassword(event)">
        <div class="auth-field">
          <label>Password saat ini</label>
          <input type="password" id="currentPassword" required>
        </div>
        <div class="auth-field">
          <label>Password baru</label>
          <input type="password" id="newPassword" required minlength="6">
        </div>
        <div class="auth-row auth-row-end">
          <button type="button" class="auth-btn auth-btn-ghost" onclick="closeChangePassword()">Batal</button>
          <button type="submit" class="auth-btn" id="changePwSubmit">Simpan</button>
        </div>
      </form>
    </div>
  `;
  document.body.appendChild(overlay);
}

function closeChangePassword() {
  document.getElementById('changePwOverlay')?.remove();
}

async function handleChangePassword(evt) {
  evt.preventDefault();
  const currentPassword = document.getElementById('currentPassword').value;
  const newPassword = document.getElementById('newPassword').value;
  const errEl = document.getElementById('changePwError');
  const btn = document.getElementById('changePwSubmit');
  errEl.style.display = 'none';
  btn.disabled = true;
  try {
    const res = await apiFetch(`${AUTH_API_BASE}/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal mengubah password');
    closeChangePassword();
    alertDismissible('Password berhasil diubah.', 'password-changed');
  } catch (err) {
    if (err.message !== 'unauthorized') {
      errEl.textContent = err.message;
      errEl.style.display = 'block';
    }
  } finally {
    btn.disabled = false;
  }
  return false;
}

async function initAuth() {
  const token = getToken();
  if (!token) return renderLogin();

  try {
    const res = await apiFetch(`${AUTH_API_BASE}/me`);
    if (!res.ok) throw new Error('unauthorized');
    const user = await res.json();
    currentUser = user;
    document.getElementById('userMenuEmail').textContent = user.email;
    document.getElementById('userMenuName').textContent = user.name || user.email;
    showApp();
  } catch (err) {
    renderLogin();
  }
}

document.addEventListener('DOMContentLoaded', initAuth);
