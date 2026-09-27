# Booking Order approval registers Form 3D for customs research instead of deciding it

Master's order-level Approve (ADR-0007) used to insert each Form 3D into `form_3d` already at `bc_status = 'DISETUJUI'`. That quietly made the operator's "booking OK" count as Kasi Pabean's customs entry decision. It contradicted CONTEXT.md, which says `bc_status` is separate from and not synced with the Customer-facing `valid` field. It also meant a normally approved order never appeared anywhere in the Pengawasan pipeline: Penelitian Tab 1 and the Beranda Kelompok Tongkang card only list pending statuses, and `masuk_kp_at` is only set by Tab 1's entry decision. So the Beranda showed 0 on every card for real data.

We changed Approve to *register* the order with Customs instead of deciding for it. Each Form 3D is inserted at `PROSES_PENELITIAN`. Each of the order's barge trips is copied into `barges` at `PROSES_PENELITIAN`, linked to the Form 3D the Customer chose for it on the Booking Order form. The customs entry decision is now made only in Penelitian Tab 1, by a Master user acting as customs officer, and is logged in `bc_audit_log`.

## Consequences

- **Re-approval is additive.** When an edited order is approved again, only newly added Form 3Ds and barges are registered. Existing rows keep their customs decisions. A Form 3D or barge the Customer removed stays in the customs tables, because customs records never vanish, and a note is posted to the order's chat. Once `masuk_kp_at` is set, the Customer can't remove or reassign a Form 3D or barge that customs has already decided.
- **Existing data needs a one-off fix.** A `form_3d` row at `DISETUJUI` with no `form_3d_entry` audit record and an empty `masuk_kp_at` was created by the old shortcut, not by a customs decision. It is reset to `PROSES_PENELITIAN`, and its barges are copied over. Seed demo rows have timestamps or audit records, so they are left alone.
- **Downstream stages get real writers.** Once entry is a real customs step, the rest of the pipeline needs Master actions too. Approving Izin Muat in Tab 2 sets `mulai_muat_at`, and it is only allowed once a Form 3D and every barge in its group are `DISETUJUI`. A Selesai Muat action sets `selesai_muat_at`, can't be undone, and is logged. Both are logged in `bc_audit_log`.
- **Research happens after loading, and a vessel inside the Kawasan Pabean can't be cancelled.** The Time Sheet can only be complete once loading ends, so the loading-completion research buttons live in Penelitian Tab 5 (after Selesai Muat), and Tab 4 keeps only Selesai Muat. Tab 5 shows each vessel's real research status and reads "Selesai" only once research is approved. Once `masuk_kp_at` is set, the Customer's Cancel is refused, so "a CANCELED order is never in the pipeline" holds without an exception.

## Considered Options

- **Keep the shortcut and have Beranda read Booking Order status.** Rejected: Booking Order Status is the booking's commercial state, not the vessel's customs stage. Merging the two makes customs look approved when no customs officer has looked at it.
