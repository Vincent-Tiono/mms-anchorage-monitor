# PDP (Port/Anchorage Digital Platform)

Booking, documents, and vessel-operation tracking for an anchorage. Each Shipper manages their own data; a Master User (the anchorage owner or their staff) monitors all Shippers' data read-only.

## Language

**Shipper**:
A tenant organization that logs in and fills its own data — company profile, documents, vessel plans, barges, booking orders. Same entity as the "Company" tables already in code (`company_general_info` and siblings); "Shipper" is the canonical domain term, "Company" is legacy table naming for the same thing; the code and DB still spell it `customer` (`customer_id`, see ADR-0016). A Shipper is always the exporter (Eksportir) of the cargo on its own Booking Orders — customs-facing Nama Eksportir and NPWP are the Shipper's own company profile, not a separate party.
_Avoid_: Customer, Pelanggan, Company (as a separate concept from Shipper), Client, Tenant, Account. Perusahaan names only the Shipper's own company-profile section, not the party.

**Master User**:
A role held by the anchorage owner (or staff granted the role) that can view every Shipper's data across the system, read-only, through a separate interface from the Shipper-facing app. Read-only is the rule for anything Shipper-owned (company profile, documents, booking order content) — see ADR-0002 — but Master also carries two carved-out write authorities on top of that: the order-level Form 3D Approve/Reject decision (ADR-0006/0007), and the broader Bea Cukai supervision-status writes — Mother Vessel Kawasan Pabean entry, Konfirmasi/Teliti/Penelitian Kembali research-state transitions (ADR-0008). Master does not approve Barges — customs decides only the Mother Vessel (ADR-0017). There is no separate Bea Cukai role; the customs officer is a Master user.
_Avoid_: Admin, Super User. _Avoid_: describing Master as unconditionally read-only — it is read-only on Shipper-owned data specifically, not on supervision records.

**Beranda**:
The Master User's home page — the single landing page for both hats a Master user wears (anchorage operator and customs officer), not a customs-only page. Holds, top to bottom, the fleet-wide [[Cargo Aktual]] roll-up and the Pengawasan Pabean section (what earlier notes call the "Bea Cukai Beranda": KPI cards). The Shipper list, from which Master drills into one Shipper's workspace, is its own sidebar page ("Shipper", right under Beranda); it replaces the former "Pelanggan" page, which no longer exists. The three Pengawasan Pabean cards count vessels by Booking Order status, one card per status: **Vessel Menunggu Persetujuan Form 3D** (`REQUESTED`), **Vessel Sedang Proses Muat** (`APPROVED`), **Mother Vessel Selesai Muat** (`CLEARED_OUTBOUND`, ADR-0018). All three cards follow the Beranda period picker: a vessel counts only if its order's ETA~ETD span overlaps the period, and each card's "Lihat" opens [[Daftar Booking]] pre-filtered to that status and Periode. Form 3D approval and the Izin Muat / Selesai Muat timestamps still exist for Laporan and cycle time but no longer place a vessel on a card.
_Avoid_: Pelanggan / Customer list (as a Master page name), Dashboard (for this page — Dashboard Ekspor is a separate page).

**Vessel**:
A ship owned/registered by a Shipper. Tracked as its own entity in `booking_order_vessels` (name, GRT, flag, IMO, dimensions...), but that table has no relation to Barge — see [[Barge]]. The "Has Barges as children" FK relationship described in earlier drafts has not been built.
_Avoid_: Ship (informal only).

**Barge**:
A tugboat+barge trip attached to a Booking Order, carrying its own [[Cargo Aktual]] and schedule (Departure Time, ETA, LHV/COA files). Real entity as of ADR-0009: a `barges` table, FK'd to `booking_orders` and (nullable, set only by the Bea Cukai module) to `form_3d`, carrying nama_tongkang, nama_tug_boat, voyage_number, jumlah_muatan_tongkang (the trip's Cargo Aktual — NULL until loading records one), dokumen_skab, dokumen_lhv, asal_jetty, surat_pernyataan, departure_time, eta. Customs does not approve Barges (ADR-0017): only the Mother Vessel is decided. `barges.bc_status` is dormant — no longer read or written; historical `barge` rows in `bc_audit_log` stay as record. Each Barge trip belongs to exactly one of its Booking Order's Form 3Ds — that link is the customs join key, not a decision unit. The Shipper no longer picks it: a trip joins the order's first Form 3D, except trips saved earlier with an explicit pick, which keep it. Once the Mother Vessel has entered the Kawasan Pabean, the Shipper can no longer remove a Barge or move it to another Form 3D. The Shipper-facing Booking Order form still reads/writes `review.barges[]` (`backend/routes/bookingOrder.js`, `frontend/js/bookingOrder.js`) unchanged; the `barges` table is populated by `backend/scripts/migrate-bea-cukai-entities.js` and is what the (still unbuilt) Bea Cukai module reads/writes. The "FK to Vessel" model described in earlier drafts of this doc remains aspirational and has not been built — `barges` FKs to Booking Order and Form 3D, not Vessel.

**Operation**:
A voyage/port-call record for a Shipper (arrival/departure, cargo, tugboat/barge in transit). Currently disabled/hidden from the app's navigation (`frontend/index.html`, commented out). Stores vessel and barge names as free-text columns (`nama_kapal_barge`, `gt_barge`...), not FKs — same gap as [[Vessel]] and [[Barge]]. The only place in the app with real `DATETIME` columns for arrival/departure, unlike Booking Order's `dd-MM-yyyy` string dates.

**Booking Order**:
A Shipper's request to book cargo space. Has a real backend (`backend/routes/bookingOrder.js`, `booking_orders` MySQL table) — this supersedes the "frontend-only mock data with no backend" note in ADR 0004; that ADR's reasoning is now stale. Top-level columns hold the list fields (status, vessel, eta as a `dd-MM-yyyy` string, etc.); richer per-order data (etd, lay can, barge trips, partner/surveyor info) lives in the `detail` and `review` JSON columns. Exposed read-only to the Master User (Shipping Order tab), except for the one Approve/Reject write action described below — see `docs/adr/0007-collapse-form3d-multistage-status-to-single-approval.md`.

**Status** (Booking Order lifecycle): `EDITING` (draft, Shipper filling in the Order Tunggal / Tambah form; the DB default for a new row) → `REQUESTED` (Shipper submitted via "Submit Request" on the Review page, locked, awaiting Master's decision) → `APPROVED` or `REJECTED` (Master's decision). `APPROVED` stays editable by the Shipper (Review page or Order Tunggal Edit form). On the Review page, Barge Schedule / Partner Assignment / Surveyor edits Save without losing the approval (the backend rejects an APPROVED→APPROVED save that touches Form 3D); a Form 3D change (or any Edit-form save) drops it back to `EDITING` — Submit Request (enabled only after a Form 3D change) sends it to `REQUESTED` again for a fresh Master decision. The Review page footer's **Revert Changes** restores every unsaved Review-page edit to the last loaded/saved state; on an untouched `APPROVED` order, Save stays disabled, and Submit Request stays disabled until the Form 3D changes. A `REJECTED` order stays editable on the Review page too (e.g. to re-upload Form 3D): Save resets status to `EDITING` and Submit Request sends it straight back to `REQUESTED`; the Order Tunggal Edit form (Save or Next Step) is the other way to reopen it, and this loop can repeat. Separately, from `EDITING` or `REQUESTED` the Shipper can Cancel (bin icon on the Shipping Order list) — the row is kept, never deleted, and status becomes `CANCELED` (also terminal). On the Edit form, **Save** persists the current fields as `EDITING` with no required-field check (a partial draft); **Next Step** requires every field to be filled before it will persist and advance to the Review page; **Batal** discards in-memory changes and saves nothing. There is no separate notification system: Master and Shipper both learn of a state change by seeing it on this status field in the Shipping Order list.

**Cleared Outbound** (Booking Order end state):
Once the Shipper has uploaded the Dokumen PEB and Time Sheet after Selesai Muat, **Submit Dokumen PEB** moves an `APPROVED` order to `PEB_SUBMITTED`: every Booking Order field, its Form 3Ds, Barges, Partner/Surveyor data, and the Time Sheet and PEB files lock (only Percakapan stays open). Master then decides at the order level, next to the original Form 3D decision: **Approve** sets `CLEARED_OUTBOUND`, terminal, with no revert in the app; **Reject** requires a Percakapan message and returns the order to `APPROVED`, unlocked, so the Shipper can replace the PEB and resubmit. This is a second order-level Master decision on the same `status` field, separate from the Bea Cukai [[Penelitian]] research (`bc_status`/`bc_muat_status`), which neither waits on it nor is changed by it. See ADR-0018.
_Avoid_: reading `CLEARED_OUTBOUND` as the customs stage — it is the operator's export-clearance decision, not [[Pengawasan pipeline]] Selesai.

**Pengawasan pipeline**:
The customs stages one Booking Order's Mother Vessel passes through: waiting for the customs entry decision, then **Masuk Kawasan Pabean**, then **Sedang Proses Muat** (after [[Izin Muat]] is approved), then **Selesai Muat**, then research of the loading-completion documents ([[Penelitian]]). Barges are not approved by customs and have no stage of their own. This is a separate track from Booking Order Status. Only an `APPROVED` order enters it. A `CANCELED` order is never shown. Once the vessel has entered the Kawasan Pabean, it stays in the pipeline even if the Shipper edits the order back to `EDITING`, because the vessel is physically there, and the Shipper can no longer cancel the order (only the operator can resolve that). Research of the loading-completion documents happens after Selesai Muat, not during loading. A vessel counts as **Selesai** on the Beranda only once its order is `CLEARED_OUTBOUND` (ADR-0018); the loading-completion research (Penelitian Tab 4/5) is an independent customs decision and no longer feeds a Beranda card.
_Avoid_: reading a Booking Order's Status as its customs stage.

**Laporan** (Bea Cukai):
The three exportable Master reports under Pengawasan Pabean — Pemasukan Mother Vessel, MV Selesai Pemuatan, Ikhtisar Kegiatan Pengawasan Pemuatan. Each is filtered by a **Periode**: a Tanggal Mulai and Tanggal Selesai, whole calendar days with both ends inclusive (no hour boundary). The first two list one row per customs event that happened inside the Periode; Ikhtisar lists every vessel whose loading span (Mulai Muat to Selesai Muat, or still loading) overlaps the Periode.
_Avoid_: treating the end date as a midnight cut-off that excludes that day.

**Cargo Aktual**:
Actually-loaded tonnage (MT), recorded per [[Barge]] trip by the Shipper once loading is under way. A Booking Order's Cargo Aktual is the sum of its trips' aktual; a trip with no aktual yet is *belum dimuat* and counts for nothing. CANCELED orders are excluded. There is deliberately no per-trip Cargo Plan and no Selisih (Aktual − Plan): PDP records what was loaded, not how it compares to a plan (ADR-0019).
_Avoid_: Cargo Plan, Rencana per trip, Selisih; reading the order-level `cargo_loading_plan`, `final_cargo` or Stowage Plan fields as a per-trip plan — they are order-level figures and stay.

**Periode (dashboard month)**:
The month a Booking Order — and all its barge trips — belongs to for reporting: the order's ETA month, or its creation month when no ETA is set yet (drafts). One date per order, so status counts and cargo totals for a month always cover the same orders.

**Daftar Booking**:
The Master User's cross-Shipper list of [[Booking Order]]s — one table across every Shipper, as opposed to the per-Shipper Shipping Order list Master sees only after drilling into one Shipper. Read-only. Shows every order except drafts (`EDITING`) and `CANCELED` ones, soonest ETA first. Master narrows it by Shipper (any subset; default all) and by a **Periode** of Tanggal Mulai/Tanggal Selesai (whole days, both ends inclusive; empty means all time) matched against the order's ETA~ETD span — an order shows if its span overlaps the Periode. Ten orders per page.
_Avoid_: confusing this Periode with [[Periode (dashboard month)]] — that is one month per order, this is a date range over the ETA~ETD span.

**Buyer**:
The party purchasing the cargo on a [[Booking Order]], entered as free text. Not the [[Shipper]], who is the exporter.

**Lay Can**:
The window (Lay Can From to Lay Can To) within which the [[Mother Vessel]] must arrive ready to load.

**Agent**:
The vessel's shipping agent for a [[Booking Order]], chosen from the Shipper's partners on the order.

**Surveyor**:
The cargo surveyor for a [[Booking Order]], chosen from the Shipper's partners on the order — the same party whose photos are [[Foto Surveyor]].

**Jenis Kapal**:
The [[Vessel]]'s Vessel Type (Gear / Gearless) as shown on Booking Order lists.

**Shipping Instruction**:
A reference document a Shipper attaches to a Booking Order, identified by a free-text Shipping Instruction Number the Shipper enters themselves. Number, Consignee, Notify Party, and the file are all required at add time — at least one Shipping Instruction row is mandatory on the Order Tunggal / Tambah form.

**Form 3D**:
A compliance document a Shipper attaches to a Booking Order, identified by a DP Number plus an uploaded file — both required at add time, and at least one Form 3D row is mandatory on the Order Tunggal / Tambah form. On the Shipper-facing form, its **Valid** status still works exactly as before: not set by the Shipper, defaults to Pending on add, and the Booking Order's order-level Approve/Reject action (ADR-0007) flips every attached row's Valid status to Valid in one step, with rejection leaving all rows at Pending — see [[Booking Order]] for the order-level status this action drives.
Real entity as of ADR-0009, for the Bea Cukai module: a `form_3d` table (customer_id, booking_order_id, `form_3d_number` UNIQUE, file reference, submitted_at, `bc_status`, deciding Master user id/timestamp) — Customs uses the Form 3D number as the join key linking Mother Vessel, its Barges, and loading record, which the order-level `valid` flag can't express. `bc_status` (`PROSES_PENELITIAN`/`KONFIRMASI`/`PENELITIAN_KEMBALI`/`DISETUJUI`/`DITOLAK`) is Bea Cukai's own research-state lifecycle, separate from and not synced with the Shipper-facing `valid` field. Master's order-level Approve registers each Form 3D with Customs at `PROSES_PENELITIAN`. It is the operator saying "booking OK", not the customs entry decision, which is made later in Penelitian (ADR-0015). A Form 3D registered with Customs is never removed from the customs record, even if the Shipper later deletes it from the order. The Shipper-facing form still reads/writes `review.form3Ds[]` unchanged; `form_3d` is populated by `backend/scripts/migrate-bea-cukai-entities.js` and is what the (still unbuilt) Bea Cukai module reads/writes.
_Avoid_: letting "Valid" mean self-declared/checkbox — it is always Master-User-decided. _Avoid_: treating Valid as something toggled per-row by the Master independent of the order-level approval action — that control does not exist. _Avoid_: confusing the Shipper-facing `valid` field with the Bea Cukai `bc_status` field — they are two separate statuses on two separate records now.

**Percakapan (chat thread)**:
A threaded conversation attached to one [[Booking Order]] (not per-document-row) between any user sharing that order's `customer_id` and any Master User. Appears once the order first reaches `REQUESTED` and stays visible for the rest of the order's life. Purely supplementary — posting a message never changes order status; a Reject (Form 3D or PEB) needs no message — any text typed in the chat box is sent as the reject reason, but the status change itself only happens via the explicit Approve/Reject action. Stored as `review.chatMessages[]`, following the same JSON-array pattern as `barges`/`form3Ds` rather than a new table. Each message carries `senderRole` (`customer`/`master`); a `master`-sent message additionally carries `senderTag` (`operator`/`pengawasan`) — since there is no separate Bea Cukai role (see [[Bea Cukai]]), this is how a message posted from the Bea Cukai Penelitian Tab 1 detail panel (`beaCukai.js`'s `bcChatSend`, same endpoint and thread) is shown as "Bea Cukai" rather than "Operator" on an otherwise-identical Master account. See ADR-0012.

**Chat inbox**:
A LAINNYA sidebar page that lists [[Percakapan (chat thread)]]s in one place instead of per order. Two views onto the same threads, not separate conversations. **Master Chat**: every Booking Order thread with at least one message, across all Shippers; Master can reply and Approve/Reject Form 3D from it. **Shipper Chat**: every Booking Order of the viewer's own `customer_id` whose status is `REQUESTED`/`APPROVED`/`REJECTED`, or that already has at least one message whatever its status (so a Shipper can start a thread from here, and past threads never vanish); Shipper can reply and jump to the order, but never decides. A `CANCELED` order's thread stays readable but no one can post to it. Both inboxes' sidebar items show a total-unread badge. Master browsing a Shipper's workspace does not see Shipper Chat. Unread and read state is per `customer_id`, not per user: one teammate opening a thread marks it read for the whole Shipper.
_Avoid_: treating the inbox as a separate chat channel — a message sent here is the same message the per-order chat popup shows.

**Utilitas**:
A LAINNYA sidebar item, shown identically to Shipper and Master users, that opens a hub page of big icon cards — one per general-purpose tool that belongs to no Shipper's data: **Peringatan Dini Cuaca (Nowcast)**, **Prakiraan Cuaca**, and **Jisdor & Kurs**. Each card opens its own page; there is no sidebar dropdown and no "Cuaca" grouping level — the two weather tools are siblings of Jisdor & Kurs on the hub. Utilitas stays the active sidebar item on the hub and on all three tool pages.
_Avoid_: calling it a menu group or dropdown; treating it as Shipper-only.

**Notification category**:
`notifications.category` (`operator` default, `pengawasan`) splits the `audience_role = 'master'` queue into two separable streams a Master user's bell shows with a filter toggle, since a Master user working as customs officer would otherwise drown ordinary Booking Order notifications in Bea Cukai supervision alerts and vice versa — see ADR-0012. Not a new `audience_role`: both streams still target the same Master audience, `category` just says which hat the event belongs to. `pengawasan` fires on: a Dokumen Pelengkap upload (`POST /:bookNumber/dokap/:docType`), a Bea Cukai research decision that represents a process exception (`DITOLAK` on MV entry, `PENELITIAN_KEMBALI` on loading-completion research), and an MV approval sitting past a threshold (`checkApprovalThresholds()`, checked inline on Beranda load — no cron exists in this codebase).

**Document**:
A per-Shipper compliance file of a given type (license, permit, etc.). Each Shipper holds their own copy per document type.

**FLF (Floating Loading Facility)**:
The floating/barge-mounted coal transshipment rig at the anchorage that discharges coal from a [[Barge]] into a Mother Vessel's hold (grab-crane, conveyor, weighbridge stages). Introduced for the Discharge Monitoring (CCTV) module — a Master-only mock surveillance dashboard, not a real camera integration.

**Mother Vessel**:
The receiving [[Vessel]] in a discharge operation, referenced by this name only when describing its cargo-receiving role at the FLF. Same entity as Vessel — not a separate concept.
_Avoid_: treating "Mother Vessel" as its own entity distinct from Vessel.

**Crane Type**:
The loading equipment assigned to a [[Booking Order]] on its Partner Assignment: [[FLF (Floating Loading Facility)]] or Floating Crane (FC), or none. A Gear vessel can load with its own deck cranes and need neither; a Gearless vessel cannot load without one. Distinct from **Vessel Type** (Gear / Gearless), which describes the ship, not the equipment alongside it.

**Mode Pemantauan (monitoring mode)**:
How Discharge Monitoring watches an operation, derived from [[Crane Type]] and never stored. **CCTV**: a Crane Type is assigned — the cameras sit on the FLF/FC rig, so there is a live multi-angle feed, monitored per [[Barge]] trip. **Foto Surveyor**: no Crane Type (a Gear vessel loading with its own cranes) — no rig, no cameras, so supervision relies on [[Foto Surveyor]] photos, monitored per [[Booking Order]] / Mother Vessel. A Gearless order with no Crane Type yet is in neither mode — it shows as awaiting partner assignment.
_Avoid_: deriving the mode from Vessel Type alone.

**Foto Surveyor**:
A photo of the [[Mother Vessel]] taken by the order's surveyor during loading, for Customs supervision where no CCTV exists. Two per day in fixed slots — **Pagi** and **Sore** — each from a named angle (Haluan, Buritan, Lambung Kiri, Lambung Kanan, Palka, Draft Mark — the two slots of one day never share an angle), carrying a geotag stamp (coordinates, time, surveyor, vessel, angle). A slot with no photo is *Belum diunggah* until its window closes (one hour after the slot time), then *Terlambat*.

**Bea Cukai**:
Indonesian Customs (Direktorat Jenderal Bea dan Cukai). The regulator whose supervision workflow the Master-role customs screens implement — approving a [[Mother Vessel]]'s entry to the Kawasan Pabean and researching completion documents. Barges are not approved (ADR-0017). There is no separate Bea Cukai role in this build; a Master user acts as both the anchorage operator and the customs officer. See ADR-0008 for the write-authority boundary this creates.

**Petugas Dinas Luar**:
The customs officer role, in the customer's real-world role matrix, that performs the Aksi-column supervision actions (approve, confirm, send back for re-research). In this build that distinction is flattened into the single Master role — see ADR-0008's known deferral — rather than modeled as its own level.

**Kawasan Pabean**:
The customs-supervised anchorage area. A Mother Vessel must be approved before entering it, and its position (along with tongkang/tugboat positions and the area's boundary) is what the Bea Cukai Beranda map shows.

**Penelitian**:
Customs research/review of a supervision record. Appears as a state on the research-record lifecycle Bea Cukai moves between: Konfirmasi (confirmation), Teliti (under research), and Penelitian Kembali (sent back for re-research) — the states `requireMasterSupervisionWrite`-gated routes transition a record through. Also the name of the Master-only page (four saved filters over `form_3d`, keyed on Form 3D number — see ADR-0011) where these transitions happen. A single Form 3D walks this cycle *twice*: once on `form_3d.bc_status` for the Kawasan Pabean entry decision (Tab 1), and a second time, later, on the separate `form_3d.bc_muat_status` for the loading-completion documents research (Tab 4/5) — two different decisions on the same row, not one column reused. Every transition is recorded in `bc_audit_log` (which Master user, which decision, when), the trail ADR-0008's flattened-role-matrix deferral depends on being recoverable later.
_Avoid_: assuming `bc_status` alone describes a Form 3D's full history — check `bc_muat_status` too.

**Izin Muat**:
The loading permit a Mother Vessel needs before it may start loading cargo at the FLF. A Master user (acting as Petugas Dinas Luar) approves it, and that approval is the moment loading starts (**Mulai Muat**). It can be approved once a Form 3D is `DISETUJUI` (vessel entered the Kawasan Pabean) and has at least one [[Barge]] attached (cargo has arrived); the Barges themselves need no customs approval. Loading can start while the order's other Form 3Ds are still under research. The vessel enters the Kawasan Pabean when its first Form 3D is approved. **Selesai Muat** is likewise recorded by a Master action, not taken from Discharge Monitoring and not entered by the Shipper, and it can't be undone. The Shipper does not submit anything for it; the permit exists only as the Master's approval.

**PEB (Pemberitahuan Ekspor Barang)**:
A customs export declaration. In PDP it exists only as demo rows in `peb_declarations`, read by Master's Dashboard Ekspor (ADR-0013) — not tied to Booking Orders or Shippers, and not sourced from CEISA yet. Its "exporter" is a free-text name, distinct from a Shipper.
Separately, **Dokumen PEB** is the PEB file a Shipper uploads on a Booking Order's Dokumen Pelengkap section (one file per order, replaceable until submitted; `form_3d.dokumen_peb_*`). Submitting it starts the [[Cleared Outbound (Booking Order end state)|Cleared Outbound]] decision. It is not one of the SK/SKAB/Time Sheet documents Bea Cukai researches, and it does not feed `peb_declarations`.
_Avoid_: treating PEB figures as reconcilable with Booking Order / Barge tonnage.
