// Master "Dashboard Ekspor" — PEB/export overview modelled on the customs export
// dashboard the customer shared. Reads GET /api/dashboard-ekspor, which aggregates
// peb_declarations (demo data until a CEISA feed exists — ADR-0013). Reuses the
// line-chart engine and delta chips from beaCukai.js (bcRk*).

const DE_API = window.API_ORIGIN + '/api/dashboard-ekspor';
const DE_IZIN_COLORS = { IUP: '#2a78d6', 'Tidak Ada Data': '#eda100', PKP2B: '#8a63d2', IPP: '#eb6834', IUPK: '#a8c256' };
const DE_IZIN_FALLBACK = '#c3c2b7';

const DE_STATE = { from: null, to: null, eksportir: '', kodeHs: '', izin: '', data: null };

function deNum(n) { return Number(n).toLocaleString('id-ID', { maximumFractionDigits: 0 }); }

// 92.200.000 -> "92,2 jt"; 26.640.000.000 -> "Rp26,64 M"
function deCompact(n) {
  const abs = Math.abs(n);
  const f = (v, d) => v.toLocaleString('id-ID', { maximumFractionDigits: d });
  if (abs >= 1e12) return `${f(n / 1e12, 2)} T`;
  if (abs >= 1e9) return `${f(n / 1e9, 2)} M`;
  if (abs >= 1e6) return `${f(n / 1e6, 1)} jt`;
  if (abs >= 1e3) return `${f(n / 1e3, 1)} rb`;
  return deNum(n);
}

function deDelta(pct) {
  if (pct == null) return '<span class="de-delta de-delta-flat">-</span>';
  const r = Math.round(pct * 10) / 10;
  if (Math.abs(r) < 0.05) return '<span class="de-delta de-delta-flat">0%</span>';
  return `<span class="de-delta ${r > 0 ? 'de-delta-up' : 'de-delta-down'}">${r > 0 ? '&#9650;' : '&#9660;'} ${Math.abs(r).toLocaleString('id-ID')}%</span>`;
}

function deKpiCard(label, value, pct, unit) {
  return `
    <div class="bc-rk-kpi-card">
      <div class="bc-rk-kpi-label">${label}</div>
      <div class="bc-rk-kpi-value-row">
        <span class="bc-rk-kpi-value">${value}</span>${unit ? `<span class="bc-rk-kpi-unit">${unit}</span>` : ''}
        ${deDelta(pct)}
      </div>
      <div class="bc-rk-kpi-compare">vs periode sebelumnya</div>
    </div>`;
}

// Ranked table with inline magnitude bar + % Δ column.
// cols: [{ label, cell(row) }]; valueCell renders the bar.
function deTable({ head, rows, nameKey, nameFmt, extraCols, unitKey, valueFmt, showDelta = true }) {
  if (!rows.length) return '<div class="placeholder-box">Tidak ada data pada filter ini.</div>';
  const max = Math.max(...rows.map(r => r.value), 1);
  return `
    <table class="de-table">
      <thead><tr>
        <th class="de-col-no">#</th><th>${head}</th>
        ${(extraCols || []).map(c => `<th class="de-col-extra">${c.label}</th>`).join('')}
        <th class="de-col-num">Jumlah</th>${showDelta ? '<th class="de-col-num de-col-delta">% &Delta;</th>' : ''}
      </tr></thead>
      <tbody>
        ${rows.map((r, i) => `
          <tr>
            <td class="de-col-no">${i + 1}.</td>
            <td class="de-col-name" title="${escapeHtml(r[nameKey])}">${escapeHtml(nameFmt ? nameFmt(r[nameKey]) : r[nameKey])}</td>
            ${(extraCols || []).map(c => `<td class="de-col-extra">${escapeHtml(c.cell(r))}</td>`).join('')}
            <td class="de-col-num"><span class="de-bar-cell"><span class="de-bar" style="width:${Math.max(3, r.value / max * 100).toFixed(1)}%"></span><span>${valueFmt ? valueFmt(r.value) : deNum(r.value)}</span></span></td>
            ${showDelta ? `<td class="de-col-num de-col-delta">${deDelta(r.deltaPct)}</td>` : ''}
          </tr>`).join('')}
      </tbody>
    </table>`;
}

function deDonut(items) {
  const total = items.reduce((s, i) => s + i.value, 0);
  if (!total) return '<div class="placeholder-box">Tidak ada data.</div>';
  const R = 80, r = 48, cx = 100, cy = 100;
  let angle = -Math.PI / 2;
  const arcs = items.map(it => {
    const frac = it.value / total;
    const a0 = angle, a1 = angle + frac * 2 * Math.PI;
    angle = a1;
    const color = DE_IZIN_COLORS[it.jenis_izin] || DE_IZIN_FALLBACK;
    const large = frac > 0.5 ? 1 : 0;
    const p = (rad, a) => `${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`;
    const d = frac >= 0.9999
      ? `M ${cx - R} ${cy} A ${R} ${R} 0 1 1 ${cx + R} ${cy} A ${R} ${R} 0 1 1 ${cx - R} ${cy} M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy}`
      : `M ${p(R, a0)} A ${R} ${R} 0 ${large} 1 ${p(R, a1)} L ${p(r, a1)} A ${r} ${r} 0 ${large} 0 ${p(r, a0)} Z`;
    const mid = (a0 + a1) / 2, lr = (R + r) / 2;
    const label = frac >= 0.06 ? `<text x="${(cx + lr * Math.cos(mid)).toFixed(1)}" y="${(cy + lr * Math.sin(mid) + 3).toFixed(1)}" class="de-donut-label" text-anchor="middle">${(frac * 100).toFixed(1).replace('.', ',')}%</text>` : '';
    return `<path d="${d}" fill="${color}" fill-rule="evenodd" stroke="#fff" stroke-width="1.5"><title>${escapeHtml(it.jenis_izin)}: ${deNum(it.value)} ton (${(frac * 100).toFixed(1)}%)</title></path>${label}`;
  }).join('');
  return `
    <div class="de-donut-wrap">
      <svg viewBox="0 0 200 200" class="de-donut-svg">${arcs}</svg>
      <div class="de-donut-legend">
        ${items.map(it => `<div><span class="bc-rk-stack-legend-swatch" style="background:${DE_IZIN_COLORS[it.jenis_izin] || DE_IZIN_FALLBACK}"></span>${escapeHtml(it.jenis_izin)}</div>`).join('')}
      </div>
    </div>`;
}

function deFilterSelect(id, label, options, selected, placeholder) {
  return `
    <div class="bc-filter-field">
      <label>${label}</label>
      <select id="${id}" data-placeholder="${placeholder}" data-search-placeholder="Cari..." onchange="deApplyFilters()">
        <option value="">${placeholder}</option>
        ${options.map(o => `<option value="${escapeHtml(o)}" ${o === selected ? 'selected' : ''}>${escapeHtml(o)}</option>`).join('')}
      </select>
    </div>`;
}

function deBody(d) {
  const s = d.summary;
  return `
    <div class="de-kpi-row">
      ${deKpiCard('Jumlah PEB', deNum(s.peb.current), s.peb.deltaPct)}
      ${deKpiCard('Jumlah Eksportir', deNum(s.eksportir.current), s.eksportir.deltaPct)}
      ${deKpiCard('Jumlah Barang', deCompact(s.barang.current), s.barang.deltaPct, 'ton')}
      ${deKpiCard('Bea Keluar', 'Rp' + deCompact(s.bea.current), s.bea.deltaPct)}
    </div>

    <div class="de-grid">
      <div class="de-col">
        <div class="bo-card bc-rk-chart-card">
          <div class="bc-rk-chart-head"><h3>Jumlah PEB</h3></div>
          <div class="bc-rk-chart-legend">
            <span class="bc-rk-chart-legend-item"><span class="bc-rk-chart-legend-swatch" style="background:#2a78d6"></span>Jumlah PEB</span>
            <span class="bc-rk-chart-legend-item"><span class="bc-rk-chart-legend-swatch dashed"></span>Tahun sebelumnya</span>
          </div>
          <div class="bc-rk-chart-wrap" id="deChartPeb"></div>
        </div>
        <div class="bo-card bc-rk-chart-card">
          <div class="bc-rk-chart-head"><h3>Jumlah Tonase</h3></div>
          <div class="bc-rk-chart-legend">
            <span class="bc-rk-chart-legend-item"><span class="bc-rk-chart-legend-swatch" style="background:#2a78d6"></span>Total tonase</span>
            <span class="bc-rk-chart-legend-item"><span class="bc-rk-chart-legend-swatch dashed"></span>Tahun sebelumnya</span>
          </div>
          <div class="bc-rk-chart-wrap" id="deChartTon"></div>
        </div>
      </div>

      <div class="de-col">
        <div class="bo-card bc-rk-chart-card"><div class="bc-rk-chart-head"><h3>Top Eksportir</h3></div>
          ${deTable({ head: 'Eksportir', rows: d.topEksportir, nameKey: 'nama_eksportir', extraCols: [{ label: 'Izin', cell: r => r.jenis_izin === 'Tidak Ada Data' ? '#N/A' : r.jenis_izin }] })}
        </div>
        <div class="bo-card bc-rk-chart-card"><div class="bc-rk-chart-head"><h3>Top Penerima</h3></div>
          ${deTable({ head: 'Penerima', rows: d.topPenerima, nameKey: 'nama_penerima', extraCols: [{ label: 'Satuan', cell: r => r.satuan }] })}
        </div>
      </div>

      <div class="de-col">
        <div class="bo-card bc-rk-chart-card"><div class="bc-rk-chart-head"><h3>Tujuan</h3></div>
          ${deTable({ head: 'Negara', rows: d.topTujuan, nameKey: 'negara_tujuan', extraCols: [{ label: 'Satuan', cell: r => r.satuan }] })}
        </div>
        <div class="bo-card bc-rk-chart-card"><div class="bc-rk-chart-head"><h3>Tonase per Jenis Izin</h3></div>
          ${deDonut(d.izinMix)}
        </div>
      </div>
    </div>

    <div class="de-grid-3">
      <div class="bo-card bc-rk-chart-card"><div class="bc-rk-chart-head"><h3>Kode HS</h3></div>
        ${deTable({ head: 'Kode HS', rows: d.topHs, nameKey: 'kode_hs', extraCols: [{ label: 'Satuan', cell: r => r.satuan }] })}
      </div>
      <div class="bo-card bc-rk-chart-card"><div class="bc-rk-chart-head"><h3>Kalori ARB</h3></div>
        ${deTable({ head: 'Kalori ARB', rows: d.kalori, nameKey: 'kalori_arb', extraCols: [{ label: 'Satuan', cell: r => r.satuan }], showDelta: false })}
      </div>
      <div class="bo-card bc-rk-chart-card"><div class="bc-rk-chart-head"><h3>Nama PPJK</h3></div>
        ${deTable({ head: 'PPJK', rows: d.ppjk, nameKey: 'nama_ppjk', valueFmt: deNum, showDelta: false }).replace('>Jumlah<', '>Jumlah PEB<')}
      </div>
    </div>
  `;
}

function deRenderCharts(d) {
  const trend = d.monthlyTrend.map(m => ({ ...m, shortLabel: m.label.split(' ')[0] }));
  const avg = key => trend.length ? trend.reduce((s, m) => s + m[key], 0) / trend.length : null;
  bcRkRenderChart('deChartPeb', trend, {
    currentKey: 'peb', prevKey: 'pebPrevYear', currentLabel: 'Jumlah PEB', prevLabel: 'Tahun sebelumnya',
    tooltipFmt: v => `${deNum(v)} PEB`, avgValue: avg('peb'), avgFmt: v => deNum(v),
  });
  bcRkRenderChart('deChartTon', trend, {
    currentKey: 'tonnage', prevKey: 'tonnagePrevYear', currentLabel: 'Total tonase', prevLabel: 'Tahun sebelumnya',
    tooltipFmt: v => `${deNum(v)} ton`, axisFmt: v => deCompact(v), avgValue: avg('tonnage'), avgFmt: v => deCompact(v),
  });
}

function deQuery() {
  const q = new URLSearchParams({ from: bcRkDateInputValue(DE_STATE.from), to: bcRkDateInputValue(DE_STATE.to) });
  if (DE_STATE.eksportir) q.set('eksportir', DE_STATE.eksportir);
  if (DE_STATE.kodeHs) q.set('kodeHs', DE_STATE.kodeHs);
  if (DE_STATE.izin) q.set('izin', DE_STATE.izin);
  return q.toString();
}

function deValueOf(id) { const el = document.getElementById(id); return el ? el.value : ''; }

function deApplyFilters() {
  const from = deValueOf('deFrom'), to = deValueOf('deTo');
  if (from && to && from <= to) { DE_STATE.from = new Date(from + 'T00:00:00'); DE_STATE.to = new Date(to + 'T00:00:00'); }
  DE_STATE.eksportir = deValueOf('deEksportir');
  DE_STATE.kodeHs = deValueOf('deKodeHs');
  DE_STATE.izin = deValueOf('deIzin');
  deFetchAndRender();
}

function deFilterBarHtml(opts) {
  return `
    <div class="de-filters">
      <div class="bc-filter-field"><label>Dari</label><input type="date" id="deFrom" value="${bcRkDateInputValue(DE_STATE.from)}" onchange="deApplyFilters()"></div>
      <div class="bc-filter-field"><label>Sampai</label><input type="date" id="deTo" value="${bcRkDateInputValue(DE_STATE.to)}" onchange="deApplyFilters()"></div>
      ${deFilterSelect('deEksportir', 'Nama Eksportir', opts.eksportir, DE_STATE.eksportir, 'Semua eksportir')}
      ${deFilterSelect('deKodeHs', 'Kode HS', opts.kodeHs, DE_STATE.kodeHs, 'Semua kode HS')}
      ${deFilterSelect('deIzin', 'Jenis Izin Eksportir', opts.izin, DE_STATE.izin, 'Semua jenis izin')}
    </div>`;
}

let deFiltersRendered = false;

async function deFetchAndRender() {
  const mount = document.getElementById('deBody');
  if (!mount) return;
  mount.style.opacity = '0.5';
  try {
    const res = await apiFetch(`${DE_API}?${deQuery()}`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `API ${res.status}`);
    const data = await res.json();
    DE_STATE.data = data;
    // Filter controls are built once (from the unfiltered option lists) so a
    // <select> isn't torn down while the user is choosing from it.
    if (!deFiltersRendered) {
      document.getElementById('deFilterBar').innerHTML = deFilterBarHtml(data.filterOptions);
      deFiltersRendered = true;
    }
    document.getElementById('deUpdated').textContent = data.updatedAt ? bcFormatDate(data.updatedAt) : '-';
    mount.innerHTML = deBody(data);
    deRenderCharts(data);
  } catch (err) {
    if (err.message === 'unauthorized') return;
    mount.innerHTML = `<div class="placeholder-box">Gagal memuat: ${escapeHtml(err.message)}</div>`;
  } finally {
    mount.style.opacity = '';
  }
}

function renderDashboardEkspor(container) {
  masterSetActiveNav('dashboard-ekspor');
  if (!DE_STATE.from || !DE_STATE.to) {
    const now = new Date();
    DE_STATE.from = new Date(now.getFullYear(), 0, 1);
    DE_STATE.to = now;
  }
  deFiltersRendered = false;
  container.innerHTML = `
    <div class="page-head">
      <h1>Dashboard Ekspor</h1>
      <div class="breadcrumb">Master <span class="current">/ Pengawasan Pabean / Dashboard Ekspor</span></div>
    </div>
    <div class="bc-sim-banner">Data PEB pada halaman ini adalah <strong>DATA DEMO</strong>, menunggu integrasi CEISA. Angka bukan data deklarasi sebenarnya.</div>
    <div class="de-topbar">
      <div class="de-title">DASHBOARD EKSPOR</div>
      <div class="de-updated">Update per Tgl: <strong id="deUpdated">-</strong></div>
    </div>
    <div id="deFilterBar"></div>
    <div id="deBody"><div class="placeholder-box">Memuat…</div></div>
  `;
  deFetchAndRender();
}
