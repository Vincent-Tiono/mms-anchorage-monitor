# Bea Cukai Module — Gap Analysis and Claude Code Prompt Sequence

Source material: meeting notes `PDP.docx` (Sections III–IV) and the DJBC deck
`Sistem Monitoring Tanjung Santan.pptx` (22 slides). Codebase reviewed at
`~/Desktop/pdp` on 17 Sep 2026.

---

## 1. What Bea Cukai actually asked for

Strip the two documents down and Customs is asking for four things, in this order
of importance to them.

First, a **supervision workflow with real approval gates**. Their business flow has
the exporter submitting Form 3D to get the Mother Vessel approved *before* it enters
the Kawasan Pabean, then submitting the barge list to get the tongkang approved
*before* they enter, then submitting completion documents (Stowage Plan, Ship
Particular, Time Sheet, Daftar Tongkang) after loading, which the Petugas Dinas Luar
researches and signs off with a Catatan Persetujuan Muat. Three separate gates, each
one a thing an officer clicks.

Second, a **Beranda dashboard** (slide 5) that is four counter cards across the top —
vessels inside the Kawasan Pabean that have not yet submitted a loading permit,
vessels currently loading split Geared/Gearless, barge groups awaiting Form 3D
approval with a total tongkang count, and mother vessels finished loading that need a
response — then two side-by-side tables, then a map of the Kawasan Pabean showing MV,
tongkang and tugboat positions with the boundary drawn as a polygon.

Third, **five research tabs** (slides 8–14) which are really five saved filters over
one dataset keyed on Form 3D number, each with its own column set and its own action
buttons. Tab 4 is explicitly described in the notes as a merge of loading-process data
with the Form 3D code as the key, and Tabs 2 and 3 feed it.

Fourth, **four downloadable reports** (slide 15), all filtered by *date plus time*
boundaries — start date + start hour, end date + end hour. The example output on
slide 16 is deliberately plain: Eksportir, Sarana Pengangkut, Jenis Vessel, Mulai
Muat, Jam Mulai Muat, Selesai Muat, Jam Selesai Muat.

Slide 6's "Dashboard Monitoring General" is a different animal and Section 3 below
explains why you should treat it separately.

---

## 2. The five gaps between that and your current code

This is the part worth reading before you write a single prompt. Four of these are
schema problems, and if you let Claude Code build the UI first it will build it on
top of data shapes that cannot support the features, and you will rewrite it.

**There is no Bea Cukai role.** `database/schema_users.sql` defines
`role ENUM('customer','master')` and `backend/middleware/auth.js` hard-rejects any
token whose role is not one of those two. Every route guard is built on that binary,
and `requireCustomerWrite` encodes "master is read-only" as a blanket rule. Customs is
a third actor who is neither — they are a regulator who must *write* (approve, confirm,
send back for re-research), which is precisely what ADR-0002 forbids Master from doing.
Worse, slide 17 shows Customs is not one role but three: Kepala Kantor / Kasi PKC /
Kasi P2 get view and download only, Petugas Dinas Luar gets view, download and every
Aksi-column interaction, and P2 gets view plus a fuller download including P2-only
data. So you need a role plus a permission level inside it.

**Form 3D is an attachment, not an entity.** Today a Form 3D is a row inside
`booking_orders.review.form3Ds[]` — a DP number, a file, and a `valid` flag that flips
to Valid wholesale when the Master approves the order (ADR-0007). For Customs, the
Form 3D number *is the join key*: it links the mother vessel record, the barge group,
and the loading record. Tab 4 exists only because that key lets you merge them. You
cannot query, filter, or join a JSON array element that way at any reasonable cost, and
the approval semantics are wrong too — Customs approves the MV entry and the barge
group as separate decisions, not as one order-level flip.

**Barges are free text with no table.** `CONTEXT.md` is blunt about this: Barge is "not
a real entity today — no table, no FK", stored as objects in `review.barges[]` with
keys `tug`, `barge`, `plan`, `date`, `eta`, `lhv`, `coa`. Customs' Tab 3 needs a row per
barge carrying Nama Tongkang, Nama Tug Boat, No. Form3D, Nama Mother Vessel, Voyage
Number, Jumlah Muatan Tongkang, Dokumen SKAB, Dokumen LHV, Asal Jetty, Surat
Pernyataan, a per-row status and a per-row Approve button. Six of those eleven fields
do not exist in any form today, and per-row approval is impossible without per-row
identity.

**Dates are `dd-MM-yyyy` strings.** `booking_orders.eta` is a `VARCHAR(20)` holding a
formatted string, and `CONTEXT.md` notes the only real `DATETIME` columns in the app
live in the disabled Operation module. Now look at what Customs wants: "Usia Masuk KP
(Waktu Tunggu)" rendered as `5 Hari 12 Jam` and sorted oldest-first by default;
"Durasi Pemuatan" rendered as `3 hari 8 jam`; and all four reports filtered by a date
*and an hour* on both ends. None of that is computable from a `dd-MM-yyyy` string.
This is the same blocker as the cycle-time data you flagged — the data isn't missing
so much as the column type cannot hold it. Fix the types before you fake the values,
or you will fake them twice.

**The status vocabulary doesn't overlap.** You have `EDITING → REQUESTED → APPROVED /
REJECTED / CANCELED` at the order level. Customs' screens show `Proses Penelitian`,
`Konfirmasi`, `Penelitian Kembali`, `Menunggu Approve`, `Menunggu Respon Petugas`,
`Belum Submit Dokap`, `Selesai`, and `Menunggu Kargo` / `Menunggu Tongkang Approval`
as a separate "Status Kendala" axis. Do not try to widen the existing enum — these are
a different lifecycle belonging to a different actor, tracked per gate. Add a parallel
customs-status track and leave the commercial booking status alone.

One genuinely good piece of news: requirement C.3, "filter dijadikan dropdown search",
is already satisfied. Your `frontend/js/searchSelect.js` auto-enhances every `<select>`
in the DOM and adds a search box once there are five or more real options. Claude Code
just needs to write plain `<select>` elements and the requirement is met for free.

---

## 3. Four things to settle before you code

**The General Dashboard on slide 6 is not your data.** Look closely at that screenshot —
Jumlah PEB, Bea Keluar in rupiah, Kode HS, Top Penerima, Nama PPJK, export destination
countries. That is CEISA/PEB customs-declaration data that lives in DJBC's own systems.
PDP is an anchorage platform; it will never be the system of record for a PEB number or
an export duty amount. If you build a convincing-looking version of that screen from
simulated numbers, you are implicitly promising a CEISA integration. My suggestion is
to build a scoped-down "Ringkasan Kegiatan Tanjung Santan" from data you genuinely own
(vessel counts, tonnage, top exporters by tonnage through this anchorage, destination
mix, period comparison), label clearly what is out of scope, and put the question back
to them in the next meeting: does the general dashboard come from CEISA, or do you want
PDP's anchorage-scoped equivalent? Do not let this one quietly become your problem.

**Simulated numbers must look simulated.** You are demoing to a regulator. If an officer
screenshots a cycle-time figure that you generated from a hash function and it ends up
in a report, that is a bad day. Every simulated value should carry a visible marker — a
small "SIMULASI" chip on the card, a footnote on the table, a legend entry — and the
whole demo should have one banner saying the data source is not yet live. Build it so
the marker disappears automatically when a real value arrives, rather than as decoration
you strip out later.

**Two requirements in the notes contradict each other, and one is nonsense as written.**
Item A.6 says delete Cargo Loading Plan from views where it's not needed, but item C.5
says show Rencana Kargo and Actual Kargo on the Vessel Overview — and Cargo Loading Plan
*is* Rencana Kargo. The sensible reading is: drop it from the Customs detail form,
keep it as the plan side of the plan-versus-actual comparison. Item A.7, "Departure
diganti menjadi Port of Loading", cannot be literal — your `Departure` field
(`bofEtd`, labelled "Estimate Departure") is a date, and Port of Loading is a place.
Both belong on a short list of items to confirm with them.

> **Update (2026-09-23):** the Vessels Overview page has been removed. C.5 is now
> covered by the Master Beranda's fleet-wide Cargo Plan / Cargo Aktual variance
> (per-trip sums, see CONTEXT.md), which settles the A.6 vs C.5 conflict — Cargo
> Loading Plan survives only as the plan side of that comparison. A.7 is still open.

**A.2 and A.3 also read as a contradiction but aren't.** A.2 says remove Loading Point
because there is only one (Tanjung Santan); A.3 says rename Loading Point to Last Port.
The resolution is that the *selector* goes away because it has one option, and the field
is repurposed as Last Port, which is a different thing — the previous port of call. And
note your code is already half-way through this rename and currently broken:
`bookingOrder.js` line 1477 renders a cell labelled "Last Port" and line 1478 renders
another labelled "Loading Point", both bound to the same `d.loadingPoint` value.

**Slide 21 is a question to you, not a requirement.** They asked what data P2 needs for
risk and compliance analysis of exporters that isn't already on the requirements list.
That needs a prepared answer at the next meeting, not code. Worth drafting something on
exporter history, repeat-deviation patterns between plan and actual tonnage, barge-group
composition changes, and timing anomalies — all things PDP genuinely sees and CEISA
does not.

---

## 4. The prompt sequence

Run these in order. The dependency chain is real: prompts 5 onward all assume 1–4
landed. Use plan mode (`shift+tab`) for prompts 1 and 2 and read the plan before
accepting — those two set the data model everything else sits on.

Start each Claude Code session by having it read the repo conventions:

```
Read CLAUDE.md, CONTEXT.md, and all files in docs/adr/ before doing anything.
This is a vanilla-JS frontend with no build step: global functions, one module
per file in frontend/js/, each exposing a render*(container) entry point, script
tags registered in frontend/index.html. Backend is Express + mysql2 with routes
in backend/routes/ and tables created via ensureTable() inside the route module.
Follow these conventions exactly. Do not introduce React, a bundler, or a
framework.
```

---

### Prompt 1 — Bea Cukai role and permission levels

> Add a third user role, `beacukai`, alongside `customer` and `master`.
>
> In `database/schema_users.sql` widen the role ENUM to
> `('customer','master','beacukai')` and add a nullable `bc_level`
> `ENUM('petugas_dinas_luar','kasi','p2')` column. Write the migration script under
> `backend/scripts/` following the pattern of `migrate-multi-tenancy.js`.
>
> In `backend/middleware/auth.js`, accept `beacukai` tokens, and add
> `requireBeaCukai` plus `requireBeaCukaiAction` — the latter passing only for
> `bc_level = 'petugas_dinas_luar'`, which per the customer's role matrix is the only
> level allowed to use Aksi-column controls. `kasi` and `p2` get view and report
> download only; `p2` additionally sees P2-only report columns, so add a
> `canSeeP2Data` helper. Leave `requireCustomerWrite` semantics untouched — a Bea
> Cukai user is not a customer and must never be able to edit customer-owned data.
>
> A Bea Cukai user sees every customer's data, like Master, so they have no
> `customer_id` of their own. Extend `resolveCustomerId` accordingly.
>
> Write `docs/adr/0008-bea-cukai-as-third-role-with-write-authority.md` explaining why
> this is not a violation of ADR-0002's read-only rule: Master is read-only because it
> is the anchorage operator viewing tenant data; Bea Cukai is a regulator whose
> approvals are the point of the module.
>
> Update CONTEXT.md's Language section with **Bea Cukai**, **Petugas Dinas Luar** and
> **Kawasan Pabean** as domain terms.

---

### Prompt 2 — Promote Form 3D and Barge to real entities, and fix the date types

Run this in plan mode. It is the biggest change in the sequence.

> Three related schema changes. Plan all three together before writing code.
>
> **(a) Form 3D becomes a first-class entity.** Today it lives in
> `booking_orders.review.form3Ds[]` as a DP number plus a file with a `valid` flag
> flipped wholesale by the order-level approval (ADR-0007). Bea Cukai uses the Form 3D
> number as the join key linking mother vessel, barge group, and loading record.
> Create a `form_3d` table: id, customer_id, booking_order_id, form_3d_number (unique),
> file reference, submitted_at DATETIME, plus a `bc_status` column with values
> `PROSES_PENELITIAN`, `KONFIRMASI`, `PENELITIAN_KEMBALI`, `DISETUJUI`, `DITOLAK`, and
> the id and timestamp of the deciding officer. Backfill from the existing JSON on
> migration and keep the JSON array readable so nothing breaks mid-migration.
>
> **(b) Barges become rows.** Create a `barges` table with a FK to `form_3d` and to
> `booking_orders`, carrying: nama_tongkang, nama_tug_boat, voyage_number,
> jumlah_muatan_tongkang, dokumen_skab, dokumen_lhv, asal_jetty, surat_pernyataan,
> departure_time DATETIME, eta DATETIME, and its own `bc_status` on the same enum as
> above, because Customs approves barge groups as a decision separate from the MV
> decision. Backfill from `review.barges[]`, mapping `tug`→nama_tug_boat,
> `barge`→nama_tongkang, `plan`→jumlah_muatan_tongkang, `date`→departure_time,
> `eta`→eta, `lhv`→dokumen_lhv. The six fields with no source (SKAB, asal jetty,
> surat pernyataan, voyage number, and the two doc references) stay NULL for now —
> prompt 4 fills them.
>
> **(c) Real datetimes.** Bea Cukai needs waiting time rendered as "5 Hari 12 Jam",
> loading duration as "3 hari 8 jam", and reports filtered by date *and* hour on both
> ends. None of that works on `dd-MM-yyyy` VARCHARs. Add proper DATETIME columns
> alongside the existing string columns rather than replacing them — `eta_dt`,
> `etd_dt`, `masuk_kp_at`, `mulai_muat_at`, `selesai_muat_at` — populate them from the
> string columns on migration, and write both on save going forward. The customer-facing
> UI keeps using the string columns; the Bea Cukai module reads only the DATETIME ones.
> Do not break the existing Booking Order form.
>
> Update CONTEXT.md — the Barge and Form 3D entries currently state these are *not*
> real entities, and that stops being true here. Write an ADR for the change.

---

### Prompt 3 — Derived time metrics

> Add a `backend/lib/bcMetrics.js` module computing, from the DATETIME columns added in
> the previous step:
>
> - `usiaMasukKP(masuk_kp_at, now)` → `{ days, hours }`, for the "Usia Masuk KP (Waktu
>   Tunggu)" column that Tab 2 sorts oldest-first by default
> - `durasiPemuatan(mulai_muat_at, selesai_muat_at)` → `{ days, hours }`
> - `cycleTimePerVessel` and `cycleTimePerBarge` — arrival to departure, and the
>   breakdown into waiting / loading / documentation segments
> - Indonesian formatters: `5 Hari 12 Jam`, `3 hari 8 jam`
>
> Every function must return `null` for missing inputs rather than guessing, so the UI
> can tell "we don't know yet" from "zero". The simulation layer in the next prompt
> supplies values only where these return null.

---

### Prompt 4 — The simulation layer

This is where your "random sensible numbers" requirement lands, and it needs to be one
module, not scattered fallbacks.

> Create `backend/lib/bcSimulation.js`, the single place where simulated data is
> produced for the Bea Cukai module. Nothing outside this file may invent a value.
>
> Use the deterministic seeded-hash approach already in the codebase —
> `dmHash()` in `frontend/js/dischargeMonitoring.js`. Seed from a stable natural key
> (form 3D number, vessel name, barge name) so a given vessel shows the same numbers on
> every page load and across restarts. Never use `Math.random()`: the customer will be
> screenshotting these screens and values that jump between refreshes destroy
> credibility.
>
> Simulate, within these ranges, only when the real value is null:
>
> - Timesheet-derived timings (shippers haven't uploaded any yet): mulai/selesai muat
>   3–6 days apart, start hours 07:00–10:00, end hours 14:00–18:00
> - Cycle time per vessel 4–8 days; per barge 8–36 hours
> - Jumlah Muatan per Tongkang 5,000–12,000 MT; Jumlah Kargo Final as the sum of the
>   group's barges, within ±3% of the plan
> - Document numbers: SKAB `SKAB-{year}-{seq}`, LHV `LHV-{year}-{seq}`, LS `LS-{seq}`
> - Asal Jetty drawn from a fixed list of real East/South Kalimantan jetties: Jetty
>   Marina Balikpapan, Jetty Tanjung Batu Bontang, Jetty Sungai Guntung Banjarmasin,
>   Jetty Muara Berau, Jetty Tarakan
> - Voyage numbers `VG-{nnn}`, NPWP in valid `nn.nnn.nnn.n-nnn.nnn` format, buyer names
>   and destination countries from a fixed plausible list
> - Vessel, barge and tugboat positions: coordinates inside the Kawasan Pabean polygon,
>   drifting slightly per request so the map looks alive
>
> Every simulated value must come back wrapped as `{ value, simulated: true }` so the
> frontend can mark it. Export a single `SIMULATION_ENABLED` flag, read from an env
> var, that turns the whole layer off in one move once real data arrives.

---

### Prompt 5 — Bea Cukai app shell and Beranda dashboard

> Build the Bea Cukai shell and landing dashboard, matching slide 5 of the customer's
> deck.
>
> New `frontend/js/beaCukai.js` with a `beaCukaiSidebarNavHtml()` following the pattern
> of `masterSidebarNavHtml()` in `master.js`, and four nav entries: Beranda, Penelitian,
> Laporan, Pengaturan. Wire it into `showApp()` in `app.js` as a third branch alongside
> the master branch. Register the script in `index.html`.
>
> Beranda has three bands. Across the top, four KPI cards, each with an icon, a large
> count, a secondary metric and an explanatory caption:
>
> 1. *Vessel Masuk Kawasan Pabean (Belum Submit Izin Muat)* — count, plus an estimated
>    loading-start date range. Caption: awaiting Petugas Dinas Luar approval, conditional
>    on Form 3D being approved by Kasi Pabean.
> 2. *Vessel Sedang Proses Muat* — count, split Geared / Gearless.
> 3. *Kelompok Tongkang (Form 3D)* — group count, plus total tongkang across groups.
>    Caption: awaiting Petugas Dinas Luar approval.
> 4. *Mother Vessel Selesai Muat (Butuh Respon/Penelitian)* — count. Caption: documents
>    submitted, no officer response yet.
>
> Middle band, two tables side by side: *Daftar Vessel Sedang Diproses Muat* (No, Nama
> Vessel, IMO, Eksportir, Jenis Muatan, Estimasi Complete, Status) and *Daftar Kelompok
> Tongkang (Form 3D)* (No, Form 3D, Kelompok Tongkang, Jumlah Tongkang, Vessel Tujuan,
> Status). Each gets a "Lihat Semua →" link into the matching Penelitian tab.
>
> Bottom band, a Leaflet map — Leaflet is already loaded in `index.html` — titled *Peta
> Posisi Kapal, Tongkang dan Tugboat*. Draw the Kawasan Pabean boundary as a dashed
> yellow polygon and the outer boundary dashed red, with distinct markers for Mother
> Vessel, Tongkang/Barge and Tugboat. Clicking a marker opens a popup with vessel name,
> lat/lon, exporter and planned cargo. Include a legend panel and, beside it, filter
> dropdowns for vessel and status plus a free-text search — write them as plain
> `<select>` elements and `searchSelect.js` will enhance them automatically per
> CLAUDE.md.
>
> Any value sourced from `bcSimulation` renders with a small "SIMULASI" chip, and the
> page carries one banner stating that positions and timings are simulated pending live
> integration.

---

### Prompt 6 — The five Penelitian tabs

Do this as one prompt so the shared table component gets built once, but tell it to
land the tabs one at a time.

> Build the Penelitian page: a tab bar over one shared filterable table component, five
> tabs, all keyed on Form 3D number. Each tab gets a blue info banner above the filters
> explaining exactly what that list contains — the customer's deck has this on every
> screen and it's how officers know which list they're in.
>
> **Tab 1 — Detail Penelitian Pemasukan Mother Vessel.** MVs notified to the Kawasan
> Pabean whose loading permit is not yet approved. Columns: No, Nama Vessel, No. Voyage,
> Book Order (optional), Nama Eksportir, NPWP, Nama Buyer, Jenis Vessel, Jenis Pemuatan,
> Negara Tujuan, Rencana Jumlah Cargo (MT), Rencana Jumlah Tongkang, Jenis Muatan/Jenis
> Barang, Tgl. Perkiraan Ekspor, No. Form3D, Dokumen Form3D (Preview/Unduh), Status,
> Aksi. Filters: date range, Negara Tujuan, Status, free-text search. Selecting a row
> opens a detail panel below with an Informasi Utama / Dokumen Pendukung tab pair on the
> left, and on the right the Form3D document with Preview/Unduh plus a Percakapan thread.
>
> **Tab 2 — Daftar Mother Vessel Waiting for Cargo.** Form3D approved, cargo not yet
> arrived or barge list not yet approved. Columns: No, Nama Vessel, No. Voyage, **Usia
> Masuk KP (Waktu Tunggu)** as a highlighted chip, Tanggal Masuk KP, Status Kendala
> (`Menunggu Kargo` / `Menunggu Tongkang Approval`), Dokumen Form3D, Aksi (Detail MV).
> Default sort is Usia Masuk KP descending, oldest first — surface that as a visible
> label on the table, as the customer's mockup does.
>
> **Tab 3 — Daftar Kelompok Pemasukan Tongkang ke Kawasan Pabean.** Barge groups
> notified but not yet approved. Columns: No, Nama Tongkang, Nama Tug Boat, No. Form3D,
> Nama Mother Vessel, Voyage Number, Jumlah Muatan Tongkang, Dokumen SKAB, Dokumen LHV,
> Asal Jetty, Surat Pernyataan (Preview/Unduh), Status, Aksi. Detail panel below with
> group composition, document numbers and location, the Surat Pernyataan, and a
> Percakapan thread.
>
> **Tab 4 — Daftar Mother Vessel Proses Pemuatan.** Per the meeting notes this tab is a
> *merge* of MV data and loading data with Form 3D as the key — build it as a join, not
> a copy. Columns: everything in Tab 1, then Dokumen Pelengkap (Stowage Plan, Ship
> Particular, Time Sheet — one Unduh button), Nama Tongkang (rekapitulasi), Nama Tug Boat
> (rekapitulasi), Jml. Tongkang Final, Jml. Muatan Per Tongkang, Jml. Kargo Final, Tgl.
> Mulai Muat, Jam Mulai, Tgl. Selesai Muat, Jam Selesai, Dokumen LS (optional), Status,
> Aksi. Statuses seen here: Menunggu Respon Petugas, Proses Penelitian, Konfirmasi,
> Penelitian Kembali, Belum Submit Dokap.
>
> **Tab 5 — Daftar Mother Vessel Selesai Proses Pemuatan.** Same columns as Tab 4 plus
> **Durasi Pemuatan**, status always Selesai, no Aksi buttons. This tab is the row source
> for report 3.
>
> Action buttons (Konfirmasi / Teliti / Approve) render only for
> `bc_level = 'petugas_dinas_luar'`; other levels see the row without the Aksi column.
> Each action writes the new `bc_status` and appends to an audit trail. Per requirement
> C.2, no Simpan/Berikutnya/input buttons anywhere in the Bea Cukai view — this interface
> approves and researches, it never authors.

---

### Prompt 7 — Laporan

> Build the Laporan page. One filter bar at the top: Tanggal Pelaksanaan Mulai and
> Tanggal Pelaksanaan Selesai — whole days, both inclusive, no hour boundary (an
> earlier version required Jam Batas Awal/Akhir; dropped because a midnight end
> boundary silently excluded the end date's own events). Filtering runs against the
> DATETIME columns, not the `dd-MM-yyyy` strings.
>
> Four reports, each previewing on screen and exporting to both XLSX and PDF:
>
> 1. **Laporan Pemasukan Mother Vessel** — MV entries in the window.
> 2. **Laporan Pemasukan Barge** — barge entries in the window.
> 3. **Laporan MV Selesai Pemuatan** — complete rows from Tab 5.
> 4. **Ikhtisar Kegiatan Pengawasan Pemuatan** — simple extract across Tabs 4 and 5.
>    The customer's example (deck slide 16) has exactly these columns and nothing else:
>    No., Eksportir, Sarana Pengangkut, Jenis Vessel, Mulai Muat, Jam Mulai Muat,
>    Selesai Muat, Jam Selesai Muat. Where loading has not finished, Selesai Muat reads
>    "Process Loading" and Jam Selesai Muat reads "-". Match that output shape exactly —
>    it is the one piece of the spec they showed us rendered, so it is the one they will
>    check first.
>
> All four available to every Bea Cukai level; report 4 includes P2-only columns when
> `canSeeP2Data` is true. Any simulated value carries a footnote marker and the export
> carries a footer noting which columns are simulated.

---

### Prompt 8 — Ringkasan Umum (scoped general dashboard)

Read Section 3 above before running this one.

> Build a Ringkasan Umum page for Bea Cukai, scoped deliberately to data PDP owns.
> A period selector drives everything. Show: vessel count and tonnage through the
> anchorage with period-over-period deltas; monthly trend lines for vessel count and
> tonnage against the previous year; Top Eksportir by tonnage; destination-country mix;
> vessel-type split Geared/Gearless; and average cycle time with its trend.
>
> Do **not** build Jumlah PEB, Bea Keluar, Kode HS, Nama PPJK or Top Penerima. Those are
> CEISA declaration data which PDP is not the system of record for. Instead, render a
> clearly-styled panel listing those as "Memerlukan Integrasi CEISA" so the customer can
> see we understood the request and scoped it honestly.
>
> Read the dataviz skill before writing any chart code.

---

### Prompt 9 — Form and field changes

These are mechanical. Batch them, but note the two flagged items.

> Apply the customer's field changes from the meeting notes, Section IV-A.
>
> Renames and additions: `Form 3Ds` → `Form 3D` everywhere; remove the Loading Point
> selector (only one loading point exists, Tanjung Santan) and finish the half-done
> rename to Last Port — `frontend/js/bookingOrder.js` currently renders both "Last Port"
> (line 1477) and "Loading Point" (line 1478) bound to the same `d.loadingPoint`, which
> is a visible bug; add Last Port Code / Kode Pelabuhan; add Consigning Party and Notify
> Party; add an ID field on exporter data; add Nomor PEB; add Nomor Eksportir Terdaftar
> and Tanggal Berlaku Eksportir Terdaftar; add Lokasi Jetty; rename the "Kontak Keuangan"
> tab to "Informasi Lainnya" in `companyInformation.js` (keep the table name
> `company_kontak_keuangan` — this is a label change only). Mark every mandatory Form 3D
> field with a red asterisk.
>
> Hide from the **Bea Cukai view only**, keeping the columns and the customer-facing
> form intact: Country Destination, Mata Uang, Bank, Nomor Rekening, Nama Pemilik
> Rekening. These are commercial details a regulator has no need for — hide them at the
> view layer, do not drop the columns.
>
> On the Agent view: display Last Port, and add Voyage Number In and Voyage Number Out
> as fields available throughout the related process.
>
> On Vessel Overview, show Rencana Kargo and Actual Kargo side by side with the
> variance. *(Superseded: Vessels Overview was removed; the Beranda's Cargo Plan /
> Cargo Aktual variance covers this — see the §3 update.)* On the Surveyor dashboard, provide draft readings for initial figures.
>
> Two items need the customer's clarification before implementing — leave a TODO comment
> with this note rather than guessing: (a) A.6 says remove Cargo Loading Plan, but C.5
> asks for Rencana Kargo on Vessel Overview, and these are the same value; (b) A.7 says
> rename "Departure" to "Port of Loading", but our Departure field is a date
> (`bofEtd`, "Estimate Departure") and Port of Loading is a place.

---

### Prompt 10 — Notifications and chat for Bea Cukai

> Extend the notifications system for the Bea Cukai audience. `backend/lib/notifications.js`
> already has an `audience_role` column — add `'beacukai'` as a value and emit on:
> Stowage Plan uploaded; shipper input submitted; Timesheet uploaded; MV or barge group
> awaiting approval past a threshold; and any process exception (requirement C.7 and
> D.4 both ask for an alert when something goes wrong).
>
> Extend the existing Percakapan thread (`review.chatMessages[]`, rendered by
> `masterChat.js`) so a Bea Cukai officer is a participant alongside customer and master,
> with the sender role shown on each message. The customer's mockups show this thread
> inside the Tab 1 and Tab 3 detail panels — reuse the component rather than writing a
> second chat.
>
> Add the notification bell to the Bea Cukai shell, reusing `frontend/js/notifications.js`.

---

## 5. How to run this

Don't paste all ten at once. Prompts 1–4 change the data model and each should end with
a working app before you move on — run the app after each, load a Booking Order, confirm
nothing customer-facing broke. Prompts 5–8 are additive and safe to iterate on.

For prompts 2 and 6, ask for a plan first and read it. Prompt 2 decides your schema for
the next year; prompt 6 is large enough that Claude Code will want to shortcut the shared
table component into five copies, and reviewing the plan is where you catch that.

After each prompt, have it update `CONTEXT.md` and add an ADR where a real decision was
made. Your repo already has that discipline and it is what is going to keep this module
comprehensible when the customer comes back with revision round two.

Before the next meeting with Customs, have answers ready on: the CEISA question from
Section 3, the two ambiguous field changes from prompt 9, and the P2 risk-data question
from slide 21.
