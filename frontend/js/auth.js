const AUTH_API_BASE = '/api/auth';
const TOKEN_KEY = 'pdp_token';
let currentUser = null;

function getToken() {
  return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
}

function setToken(token, remember) {
  clearToken();
  (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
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

function authShell(bodyHtml) {
  return `
    <div class="auth-screen">
      <div class="auth-panel">
        <div class="auth-brand">
          <div class="auth-brand-mark">PDP</div>
          <h1>Prima Dermaga Perkasa</h1>
          <p>Sistem manajemen bongkar muat &amp; dokumen perusahaan.</p>
        </div>
        <div class="auth-form-side">
          ${bodyHtml}
        </div>
      </div>
    </div>
  `;
}

function renderLogin(flash) {
  document.getElementById('appRoot').style.display = 'none';
  const flashHtml = flash ? `<div class="auth-flash">${flash}</div>` : '';
  document.getElementById('authRoot').innerHTML = authShell(`
    <h2>Masuk ke akun Anda</h2>
    <p class="auth-subtitle">Masukkan email dan password terdaftar.</p>
    ${flashHtml}
    <div class="auth-error" id="loginError" style="display:none;"></div>
    <form onsubmit="return handleLogin(event)">
      <div class="auth-field">
        <label>Email</label>
        <input type="email" id="loginEmail" required autocomplete="username" value="traffic@mhucoal.co.id">
      </div>
      <div class="auth-field">
        <label>Password</label>
        <div class="auth-password-wrap">
          <input type="password" id="loginPassword" required autocomplete="current-password">
          <button type="button" class="auth-eye" onclick="toggleReveal('loginPassword', this)">👁</button>
        </div>
      </div>
      <div class="auth-row">
        <label class="auth-checkbox"><input type="checkbox" id="loginRemember"> Ingat saya</label>
        <button type="submit" class="auth-btn" id="loginSubmit">Masuk</button>
      </div>
    </form>
    <div class="auth-links">
      <a href="#" onclick="alert('Hubungi admin untuk reset password.'); return false;">Lupa password?</a>
      <a href="#" onclick="renderRegister(); return false;">Belum punya akun? Daftar</a>
    </div>
  `);
}

function renderRegister() {
  document.getElementById('appRoot').style.display = 'none';
  document.getElementById('authRoot').innerHTML = authShell(`
    <h2>Buat akun baru</h2>
    <p class="auth-subtitle">Daftar untuk mengakses sistem.</p>
    <div class="auth-error" id="registerError" style="display:none;"></div>
    <form onsubmit="return handleRegister(event)">
      <div class="auth-field">
        <label>Nama</label>
        <input type="text" id="registerName" required autocomplete="name">
      </div>
      <div class="auth-field">
        <label>Email</label>
        <input type="email" id="registerEmail" required autocomplete="username">
      </div>
      <div class="auth-field">
        <label>Password</label>
        <div class="auth-password-wrap">
          <input type="password" id="registerPassword" required minlength="6" autocomplete="new-password">
          <button type="button" class="auth-eye" onclick="toggleReveal('registerPassword', this)">👁</button>
        </div>
      </div>
      <div class="auth-row auth-row-end">
        <button type="submit" class="auth-btn" id="registerSubmit">Daftar</button>
      </div>
    </form>
    <div class="auth-links">
      <a href="#" onclick="renderLogin(); return false;">Sudah punya akun? Masuk</a>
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
    setToken(data.token, remember);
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
    setToken(data.token, false);
    showApp();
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
    alert('Password berhasil diubah.');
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
