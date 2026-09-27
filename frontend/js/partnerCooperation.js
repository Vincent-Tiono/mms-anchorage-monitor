const PARTNER_API_BASE = window.API_ORIGIN + '/api/partners';
const PARTNER_TYPES = ['PBM', 'Floating Crane'];
const PARTNER_ADD_CLIENT_VALUE = '__add_new__';

function pcEscapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function pcFormatDate(isoDate) {
  if (!isoDate) return '-';
  const [y, m, d] = String(isoDate).slice(0, 10).split('-');
  return `${d}-${m}-${y}`;
}

function pcParseDate(ddmmyyyy) {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec((ddmmyyyy || '').trim());
  if (!match) return null;
  const [, d, m, y] = match;
  return `${y}-${m}-${d}`;
}

// Parses "dd-MM-yyyy" or "dd-MM-yyyy HH:mm:ss" into a Date, for min/max bounds checks.
function pcParseDateTime(str) {
  const match = /^(\d{2})-(\d{2})-(\d{4})(?:\s+(\d{2}):(\d{2}):(\d{2}))?$/.exec((str || '').trim());
  if (!match) return null;
  const [, d, m, y, hh, mi, ss] = match;
  return new Date(Number(y), Number(m) - 1, Number(d), Number(hh || 0), Number(mi || 0), Number(ss || 0));
}

const PC_MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const PC_WEEKDAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
let pcDatePickerState = null;

function pcOpenDatePicker(inputEl, opts) {
  pcCloseDatePicker();
  const withTime = !!(opts && opts.withTime);
  const raw = (inputEl.value || '').trim();
  const [datePart, timePart] = withTime ? raw.split(/\s+/) : [raw];
  const current = pcParseDate(datePart);
  let viewDate;
  let selectedDate = null;
  let hour = 0, minute = 0, second = 0;
  if (current) {
    const [y, m, d] = current.split('-').map(Number);
    selectedDate = new Date(y, m - 1, d);
    viewDate = new Date(y, m - 1, 1);
  } else {
    const today = new Date();
    viewDate = new Date(today.getFullYear(), today.getMonth(), 1);
  }
  const timeMatch = withTime && /^(\d{2}):(\d{2}):(\d{2})$/.exec(timePart || '');
  if (timeMatch) {
    hour = Number(timeMatch[1]);
    minute = Number(timeMatch[2]);
    second = Number(timeMatch[3]);
  }
  const minDate = (opts && opts.minDate instanceof Date && !isNaN(opts.minDate)) ? opts.minDate : null;
  pcDatePickerState = { inputEl, viewDate, selectedDate, withTime, hour, minute, second, minDate };

  const popup = document.createElement('div');
  popup.className = 'pc-datepicker';
  popup.id = 'pcDatePicker';
  document.body.appendChild(popup);
  pcPositionDatePicker();
  pcRenderDatePicker();

  setTimeout(() => document.addEventListener('mousedown', pcDatePickerOutsideHandler), 0);
  document.addEventListener('keydown', pcDatePickerEscHandler);
  window.addEventListener('scroll', pcPositionDatePicker, true);
  window.addEventListener('resize', pcPositionDatePicker);
}

function pcPositionDatePicker() {
  const popup = document.getElementById('pcDatePicker');
  if (!popup || !pcDatePickerState) return;
  const rect = pcDatePickerState.inputEl.getBoundingClientRect();
  popup.style.top = `${rect.bottom + window.scrollY + 6}px`;
  popup.style.left = `${rect.left + window.scrollX}px`;
}

function pcDatePickerOutsideHandler(e) {
  const popup = document.getElementById('pcDatePicker');
  if (popup && !popup.contains(e.target) && e.target !== pcDatePickerState?.inputEl) {
    pcCloseDatePicker();
  }
}

function pcDatePickerEscHandler(e) {
  if (e.key === 'Escape') pcCloseDatePicker();
}

function pcCloseDatePicker() {
  document.getElementById('pcDatePicker')?.remove();
  document.removeEventListener('mousedown', pcDatePickerOutsideHandler);
  document.removeEventListener('keydown', pcDatePickerEscHandler);
  window.removeEventListener('scroll', pcPositionDatePicker, true);
  window.removeEventListener('resize', pcPositionDatePicker);
  pcDatePickerState = null;
}

function pcRenderDatePicker() {
  const popup = document.getElementById('pcDatePicker');
  if (!popup || !pcDatePickerState) return;
  const { viewDate, selectedDate, withTime, hour, minute, second, minDate } = pcDatePickerState;
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const minDay = minDate ? new Date(minDate.getFullYear(), minDate.getMonth(), minDate.getDate()) : null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayYear = today.getFullYear();

  const yearOptions = [];
  for (let y = todayYear - 15; y <= todayYear + 10; y++) yearOptions.push(y);

  const startDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const cells = [];
  for (let i = 0; i < startDay; i++) {
    cells.push({ day: daysInPrevMonth - startDay + 1 + i, muted: true, month: month - 1 });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, muted: false, month });
  }
  let trailing = 1;
  while (cells.length < 42) {
    cells.push({ day: trailing++, muted: true, month: month + 1 });
  }

  const cellsHtml = cells.map(c => {
    const cellDate = new Date(year, c.month, c.day);
    const isSelected = selectedDate
      && cellDate.getFullYear() === selectedDate.getFullYear()
      && cellDate.getMonth() === selectedDate.getMonth()
      && cellDate.getDate() === selectedDate.getDate();
    const isDisabled = !!(minDay && cellDate.getTime() < minDay.getTime());
    const cls = ['pc-dp-day'];
    if (c.muted) cls.push('muted');
    if (isSelected) cls.push('selected');
    if (isDisabled) cls.push('disabled');
    const attrs = `data-y="${cellDate.getFullYear()}" data-m="${cellDate.getMonth()}" data-d="${cellDate.getDate()}"`;
    return `<button type="button" class="${cls.join(' ')}" ${attrs} ${isDisabled ? 'disabled' : 'onclick="pcDatePickerSelectDay(this)"'}>${c.day}</button>`;
  }).join('');

  popup.innerHTML = `
    <div class="pc-dp-header">
      <select class="pc-dp-select" data-no-search-select onchange="pcDatePickerMonthChange(this)">
        ${PC_MONTH_NAMES.map((m, i) => {
          const disabled = false;
          return `<option value="${i}" ${i === month ? 'selected' : ''} ${disabled ? 'disabled' : ''}>${m}</option>`;
        }).join('')}
      </select>
      <select class="pc-dp-select" data-no-search-select onchange="pcDatePickerYearChange(this)">
        ${yearOptions.map(y => `<option value="${y}" ${y === year ? 'selected' : ''}>${y}</option>`).join('')}
      </select>
      <button type="button" class="pc-dp-nav" onclick="pcDatePickerShiftMonth(-1)" title="Sebelumnya" ${year === yearOptions[0] && month === 0 ? 'disabled' : ''}>&lsaquo;</button>
      <button type="button" class="pc-dp-nav" onclick="pcDatePickerShiftMonth(1)" title="Berikutnya" ${year === yearOptions[yearOptions.length - 1] && month === 11 ? 'disabled' : ''}>&rsaquo;</button>
    </div>
    <div class="pc-dp-weekdays">${PC_WEEKDAY_NAMES.map(w => `<span>${w}</span>`).join('')}</div>
    <div class="pc-dp-grid">${cellsHtml}</div>
    ${withTime ? `
    <div class="pc-dp-time">
      <select class="pc-dp-select" data-no-search-select onchange="pcDatePickerTimeChange('hour', this)">${pcDatePickerTimeOptions(24, hour, pcDatePickerMinFloor('hour'))}</select>
      <span class="pc-dp-time-sep">:</span>
      <select class="pc-dp-select" data-no-search-select onchange="pcDatePickerTimeChange('minute', this)">${pcDatePickerTimeOptions(60, minute, pcDatePickerMinFloor('minute'))}</select>
      <span class="pc-dp-time-sep">:</span>
      <select class="pc-dp-select" data-no-search-select onchange="pcDatePickerTimeChange('second', this)">${pcDatePickerTimeOptions(60, second, pcDatePickerMinFloor('second'))}</select>
    </div>` : ''}
    <div class="pc-dp-footer">
      <button type="button" class="btn btn-outline" onclick="pcCloseDatePicker()">Batal</button>
      <button type="button" class="btn btn-simpan" onclick="pcDatePickerApply()">Terapkan</button>
    </div>
  `;
}

function pcDatePickerTimeOptions(count, selected, min) {
  let html = '';
  for (let i = 0; i < count; i++) {
    html += `<option value="${i}" ${i === selected ? 'selected' : ''} ${i < min ? 'disabled' : ''}>${String(i).padStart(2, '0')}</option>`;
  }
  return html;
}

// Lowest allowed value for hour/minute/second, given minDate applies only when
// the picked day is the same calendar day as minDate (any later day has no floor).
function pcDatePickerMinFloor(part) {
  const st = pcDatePickerState;
  const { minDate, selectedDate, hour, minute } = st;
  if (!minDate || !selectedDate) return 0;
  const sameDay = selectedDate.getFullYear() === minDate.getFullYear()
    && selectedDate.getMonth() === minDate.getMonth()
    && selectedDate.getDate() === minDate.getDate();
  if (!sameDay) return 0;
  if (part === 'hour') return minDate.getHours();
  if (part === 'minute') return hour === minDate.getHours() ? minDate.getMinutes() : 0;
  return (hour === minDate.getHours() && minute === minDate.getMinutes()) ? minDate.getSeconds() : 0;
}

// After a day/time pick, bump the time up to minDate's time if it landed below it.
function pcDatePickerEnforceMin() {
  const st = pcDatePickerState;
  if (!st.minDate || !st.selectedDate) return;
  const sameDay = st.selectedDate.getFullYear() === st.minDate.getFullYear()
    && st.selectedDate.getMonth() === st.minDate.getMonth()
    && st.selectedDate.getDate() === st.minDate.getDate();
  if (!sameDay) return;
  const cur = st.hour * 3600 + st.minute * 60 + st.second;
  const min = st.minDate.getHours() * 3600 + st.minDate.getMinutes() * 60 + st.minDate.getSeconds();
  if (cur < min) {
    st.hour = st.minDate.getHours();
    st.minute = st.minDate.getMinutes();
    st.second = st.minDate.getSeconds();
  }
}

function pcDatePickerTimeChange(part, sel) {
  pcDatePickerState[part] = Number(sel.value);
  pcDatePickerEnforceMin();
  pcRenderDatePicker();
}

function pcDatePickerMonthChange(sel) {
  pcDatePickerState.viewDate = new Date(pcDatePickerState.viewDate.getFullYear(), Number(sel.value), 1);
  pcRenderDatePicker();
}

function pcDatePickerYearChange(sel) {
  pcDatePickerState.viewDate = new Date(Number(sel.value), pcDatePickerState.viewDate.getMonth(), 1);
  pcRenderDatePicker();
}

function pcDatePickerShiftMonth(delta) {
  const v = pcDatePickerState.viewDate;
  const next = new Date(v.getFullYear(), v.getMonth() + delta, 1);
  const today = new Date();
  const floor = new Date(today.getFullYear() - 15, 0, 1);
  const ceil = new Date(today.getFullYear() + 10, 11, 1);
  pcDatePickerState.viewDate = next < floor ? floor : next > ceil ? ceil : next;
  pcRenderDatePicker();
}

function pcDatePickerSelectDay(btn) {
  const y = Number(btn.dataset.y), m = Number(btn.dataset.m), d = Number(btn.dataset.d);
  pcDatePickerState.selectedDate = new Date(y, m, d);
  pcDatePickerState.viewDate = new Date(y, m, 1);
  pcDatePickerEnforceMin();
  pcRenderDatePicker();
}

function pcDatePickerApply() {
  const { inputEl, selectedDate, withTime, hour, minute, second, minDate } = pcDatePickerState;
  if (selectedDate) {
    const candidate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate(), withTime ? hour : 0, withTime ? minute : 0, withTime ? second : 0);
    if (minDate && candidate.getTime() < minDate.getTime()) {
      // Belt-and-suspenders: day/time pickers already block this, but guard the apply too.
      const dd = String(minDate.getDate()).padStart(2, '0');
      const mm = String(minDate.getMonth() + 1).padStart(2, '0');
      const hh = String(minDate.getHours()).padStart(2, '0');
      const mi = String(minDate.getMinutes()).padStart(2, '0');
      const ss = String(minDate.getSeconds()).padStart(2, '0');
      alert(`Waktu tidak boleh sebelum ${dd}-${mm}-${minDate.getFullYear()} ${hh}:${mi}:${ss}.`);
      return;
    }
    const dd = String(selectedDate.getDate()).padStart(2, '0');
    const mm = String(selectedDate.getMonth() + 1).padStart(2, '0');
    const yyyy = selectedDate.getFullYear();
    let value = `${dd}-${mm}-${yyyy}`;
    if (withTime) {
      const hh = String(hour).padStart(2, '0');
      const mi = String(minute).padStart(2, '0');
      const ss = String(second).padStart(2, '0');
      value += ` ${hh}:${mi}:${ss}`;
    }
    inputEl.value = value;
  }
  pcCloseDatePicker();
}

function pcRowHtml(row) {
  const preview = `<a class="doc-preview-link" href="#" onclick="pcPreview(${row.id}, '${pcEscapeHtml(row.original_filename)}'); return false;">${pcEscapeHtml(row.original_filename)}</a>`;
  return `
    <tr>
      <td>${pcEscapeHtml(row.client_name)}</td>
      <td>${pcEscapeHtml(row.partner_type)}</td>
      <td>${preview}</td>
      <td>${pcFormatDate(row.contract_end_date)}</td>
      <td class="doc-actions">
        <button class="doc-btn doc-btn-download" onclick="pcDownload(${row.id})" title="Unduh">⬇</button>
        <button class="doc-btn doc-btn-delete" onclick="pcDelete(${row.id})" title="Hapus"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>
      </td>
    </tr>
  `;
}

function pcPageHtml(rows) {
  return `
    <div class="page-head">
      <h1>Kerja Sama Mitra</h1>
      <div class="breadcrumb">Perusahaan <span class="current">/ Kerja Sama Mitra</span></div>
    </div>
    <div class="bo-toolbar">
      <button class="doc-btn doc-btn-upload" style="width:36px;height:36px;font-size:18px;" onclick="pcOpenUploadModal()" title="Tambah">+</button>
    </div>
    <div class="doc-card">
      <table class="doc-table">
        <thead><tr><th>Nama Mitra</th><th>Jenis Mitra</th><th>Pratinjau Kontrak</th><th>Tanggal Berakhir Kontrak</th><th>Aksi</th></tr></thead>
        <tbody>${rows.length ? rows.map(pcRowHtml).join('') : '<tr><td colspan="5" class="doc-empty">Belum ada data.</td></tr>'}</tbody>
      </table>
    </div>
  `;
}

async function renderPartnerCooperation(contentEl) {
  contentEl.innerHTML = `<h1>Kerja Sama Mitra</h1><div class="placeholder-box">Memuat…</div>`;
  try {
    const res = await apiFetch(scopedUrl(`${PARTNER_API_BASE}`));
    if (!res.ok) throw new Error(`API ${res.status}`);
    const rows = await res.json();
    contentEl.innerHTML = pcPageHtml(rows);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    contentEl.innerHTML = `<h1>Kerja Sama Mitra</h1><div class="placeholder-box">Gagal memuat: ${err.message}</div>`;
  }
}

function pcDownload(id) {
  window.open(withToken(scopedUrl(`${PARTNER_API_BASE}/${id}/file`)), '_blank');
}

function pcPreview(id, filename) {
  const url = withToken(scopedUrl(`${PARTNER_API_BASE}/${id}/preview`)) + '#view=FitH';
  const overlay = document.createElement('div');
  overlay.className = 'doc-preview-overlay';
  overlay.id = 'doc-preview-overlay';
  overlay.onclick = (e) => { if (e.target === overlay) pcClosePreview(); };
  overlay.innerHTML = `
    <div class="doc-preview-card">
      <div class="doc-preview-head">
        <h2>Pratinjau Kontrak ${pcEscapeHtml(filename)}</h2>
        <button class="doc-preview-close" onclick="pcClosePreview()" title="Tutup">&times;</button>
      </div>
      <div class="doc-preview-body"><iframe src="${url}"></iframe></div>
      <div class="doc-preview-foot"><button class="doc-btn doc-btn-outline" onclick="pcClosePreview()">Tutup</button></div>
    </div>
  `;
  document.body.appendChild(overlay);
  document.addEventListener('keydown', pcPreviewEscHandler);
}

function pcPreviewEscHandler(e) {
  if (e.key === 'Escape') pcClosePreview();
}

function pcClosePreview() {
  document.getElementById('doc-preview-overlay')?.remove();
  document.removeEventListener('keydown', pcPreviewEscHandler);
}

async function pcDelete(id) {
  if (!(await confirm('Hapus kontrak partner ini?'))) return;
  try {
    const res = await apiFetch(`${PARTNER_API_BASE}/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(`API ${res.status}`);
    await renderPartnerCooperation(document.getElementById('content'));
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal hapus: ' + err.message);
  }
}

async function pcOpenUploadModal() {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.id = 'pcUploadOverlay';
  overlay.onclick = (e) => { if (e.target === overlay) pcCloseUploadModal(); };
  overlay.innerHTML = `
    <div class="modal-card pc-modal-card">
      <div class="doc-preview-head">
        <h2>Unggah Dokumen</h2>
        <button class="doc-preview-close" onclick="pcCloseUploadModal()" title="Tutup">&times;</button>
      </div>
      <div class="pc-modal-body">
        <div class="pc-modal-error" id="pcUploadError" style="display:none;"></div>
        <div class="ci-grid pc-modal-grid">
          <div class="ci-field">
            <label>Harap pilih jenis klien</label>
            <select id="pcJenisClient">
              <option value="" disabled selected>Pilih Jenis Klien</option>
              ${PARTNER_TYPES.map(t => `<option value="${pcEscapeHtml(t)}">${pcEscapeHtml(t)}</option>`).join('')}
            </select>
          </div>
          <div class="ci-field">
            <label>Harap pilih klien</label>
            <select id="pcClient"><option value="" disabled selected>Pilih Klien</option></select>
          </div>
          <div class="ci-field">
            <label>Unggah kontrak</label>
            <input type="file" id="pcFile" accept="application/pdf" onchange="pcFileChange()">
          </div>
          <div class="ci-field">
            <label>Tanggal kontrak berakhir</label>
            <input type="text" id="pcContractEndDate" placeholder="dd-MM-yyyy" maxlength="10" readonly onclick="pcOpenDatePicker(this)">
          </div>
        </div>
        <div class="pc-modal-preview" id="pcFilePreviewWrap">
          <label>Pratinjau</label>
          <iframe id="pcFilePreview"></iframe>
        </div>
      </div>
      <div class="ci-actions">
        <button class="btn btn-outline" onclick="pcCloseUploadModal()">Tutup</button>
        <button class="btn btn-simpan" id="pcUploadSubmit" onclick="pcSubmitUpload()">Unggah Kontrak</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  await pcLoadClientOptions();
}

let pcFilePreviewUrl = null;

function pcFileChange() {
  const file = document.getElementById('pcFile').files[0];
  const wrap = document.getElementById('pcFilePreviewWrap');
  const frame = document.getElementById('pcFilePreview');
  if (pcFilePreviewUrl) {
    URL.revokeObjectURL(pcFilePreviewUrl);
    pcFilePreviewUrl = null;
  }
  const overlay = document.getElementById('pcUploadOverlay');
  if (file && file.type === 'application/pdf') {
    pcFilePreviewUrl = URL.createObjectURL(file);
    frame.src = `${pcFilePreviewUrl}#view=FitH`;
    wrap.classList.add('pc-modal-preview-visible');
    overlay?.classList.add('pc-has-preview');
  } else {
    frame.src = '';
    wrap.classList.remove('pc-modal-preview-visible');
    overlay?.classList.remove('pc-has-preview');
  }
}

async function pcLoadClientOptions() {
  const select = document.getElementById('pcClient');
  if (!select) return;
  try {
    const res = await apiFetch(scopedUrl(`${PARTNER_API_BASE}/clients`));
    if (!res.ok) throw new Error(`API ${res.status}`);
    const clients = await res.json();
    select.innerHTML = `
      <option value="" disabled selected>Pilih Klien</option>
      ${clients.map(c => `<option value="${c.id}">${pcEscapeHtml(c.name)}</option>`).join('')}
      <option value="${PARTNER_ADD_CLIENT_VALUE}">+ Tambah Klien Baru</option>
    `;
  } catch (err) {
    if (err.message === 'unauthorized') return;
  }
  select.onchange = () => {
    if (select.value === PARTNER_ADD_CLIENT_VALUE) pcAddClient();
  };
}

async function pcAddClient() {
  const name = prompt('Nama client baru:');
  const select = document.getElementById('pcClient');
  if (!name || !name.trim()) {
    if (select) select.value = '';
    return;
  }
  try {
    const res = await apiFetch(`${PARTNER_API_BASE}/clients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim() }),
    });
    if (!res.ok) throw new Error(`API ${res.status}`);
    const client = await res.json();
    await pcLoadClientOptions();
    document.getElementById('pcClient').value = client.id;
  } catch (err) {
    if (err.message === 'unauthorized') return;
    alert('Gagal menambah client: ' + err.message);
  }
}

function pcCloseUploadModal() {
  pcCloseDatePicker();
  document.getElementById('pcUploadOverlay')?.remove();
  if (pcFilePreviewUrl) {
    URL.revokeObjectURL(pcFilePreviewUrl);
    pcFilePreviewUrl = null;
  }
}

async function pcSubmitUpload() {
  const errEl = document.getElementById('pcUploadError');
  errEl.style.display = 'none';

  const partnerType = document.getElementById('pcJenisClient').value;
  const clientId = document.getElementById('pcClient').value;
  const file = document.getElementById('pcFile').files[0];
  const dateInput = document.getElementById('pcContractEndDate').value;
  const contractEndDate = pcParseDate(dateInput);

  if (!partnerType || !clientId || clientId === PARTNER_ADD_CLIENT_VALUE) {
    errEl.textContent = 'Harap pilih jenis client dan client.';
    errEl.style.display = 'block';
    return;
  }
  if (!file) {
    errEl.textContent = 'Harap upload kontrak.';
    errEl.style.display = 'block';
    return;
  }
  if (dateInput && !contractEndDate) {
    errEl.textContent = 'Format tanggal harus dd-MM-yyyy.';
    errEl.style.display = 'block';
    return;
  }
  if (contractEndDate) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const [y, m, d] = contractEndDate.split('-').map(Number);
    if (new Date(y, m - 1, d) <= today) {
      errEl.textContent = 'Tanggal kontrak berakhir harus setelah hari ini.';
      errEl.style.display = 'block';
      return;
    }
  }
  const body = new FormData();
  body.append('partnerType', partnerType);
  body.append('clientId', clientId);
  body.append('file', file);
  if (contractEndDate) body.append('contractEndDate', contractEndDate);

  const btn = document.getElementById('pcUploadSubmit');
  btn.disabled = true;
  try {
    const res = await apiFetch(PARTNER_API_BASE, { method: 'POST', body });
    if (!res.ok) throw new Error(`API ${res.status}`);
    pcCloseUploadModal();
    await renderPartnerCooperation(document.getElementById('content'));
  } catch (err) {
    if (err.message === 'unauthorized') return;
    errEl.textContent = 'Gagal upload: ' + err.message;
    errEl.style.display = 'block';
  } finally {
    btn.disabled = false;
  }
}
