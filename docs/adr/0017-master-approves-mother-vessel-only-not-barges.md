# Master decides the Mother Vessel only; Barges have no customs approval

ADR-0008 and ADR-0009 gave Bea Cukai two separate decisions: the Mother Vessel's Form 3D (Kawasan Pabean entry) and a barge-group approval (`barges.bc_status`, Penelitian Tab 3, "Kelompok Tongkang" on the Beranda). ADR-0015 then made Izin Muat wait until every Barge in the Form 3D's group was `DISETUJUI`. The customer's actual supervision practice does not need the second decision: customs approves the vessel, and barges are simply the cargo that arrives for it. The barge approval queue only added a step for the Master user without a real-world counterpart.

We remove Master's barge approval. Only the Mother Vessel is approved.

- **Removed:** Penelitian Tab 3 and `POST /penelitian/barge/:id/approve`; the Beranda "Kelompok Tongkang (Form 3D)" card and list; the Laporan "Pemasukan Barge" report; the overdue-barge-group notification; the `MENUNGGU_TONGKANG_APPROVAL` state on Tab 2. The Kelompok Tongkang glossary term is deleted from CONTEXT.md.
- **Izin Muat gate:** a Form 3D `DISETUJUI` with the vessel inside the Kawasan Pabean and at least one Barge attached (`MENUNGGU_KARGO` otherwise). Barge approval is no longer part of it.
- **Shipper side is unchanged.** The Booking Order barge schedule and the per-barge Form 3D picker are untouched. The one exception is the lock in `customsLockViolation()`: it used to stop a Shipper removing or reassigning a customs-*approved* barge after Kawasan Pabean entry. With no approval to key on, it now applies to every barge once `masuk_kp_at` is set, so the Shipper sees the same behavior as before.
- **Data stays.** `barges` is still populated at Booking Order approval (ADR-0015) because recaps, cargo totals and cycle time read it. `barges.bc_status` is left dormant rather than dropped, and existing `barge` rows in `bc_audit_log` are kept: dropping is hard to reverse and customs history is not deleted. Legacy `DISETUJUI` barges need no special handling.

This supersedes, in part, the barge-group decision in ADR-0008, ADR-0009 (the shared `bc_status` on `barges`) and ADR-0015 (barges registered at `PROSES_PENELITIAN`, and the barge condition on Izin Muat). Those ADRs are left as written.

## Considered Options

- **Keep barge approval but hide it.** Rejected: dead approval code and a permanently blocked Izin Muat for any barge no one approves.
- **Drop `barges.bc_status` and the audit rows.** Rejected: destructive, and nothing is gained by deleting the column.
- **Remove the Shipper's barge lock entirely.** Rejected: changes what Shippers can do once the vessel is in the Kawasan Pabean, which was explicitly out of scope.
