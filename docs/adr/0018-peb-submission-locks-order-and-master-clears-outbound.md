# PEB submission locks the Booking Order; Master's approval sets Cleared Outbound

After loading finishes, a Shipper must show export clearance. We add a last leg to the Booking Order lifecycle: the Shipper uploads a Dokumen PEB and clicks **Submit Dokumen PEB**, the whole order locks, and Master approves it into `CLEARED_OUTBOUND`.

- **New statuses on `booking_orders.status`:** `PEB_SUBMITTED` and `CLEARED_OUTBOUND`. Both are Master-only (a Shipper `PUT` can never set them). `APPROVED -> PEB_SUBMITTED` is Shipper's Submit Dokumen PEB; `PEB_SUBMITTED -> CLEARED_OUTBOUND` is Master's Approve; `PEB_SUBMITTED -> APPROVED` is Master's Reject (mandatory Percakapan message), which unlocks the order so the PEB can be replaced and resubmitted. `CLEARED_OUTBOUND` is terminal, with no revert in the app.
- **Submit gate:** a Dokumen PEB and a Time Sheet are uploaded, and Selesai Muat has been recorded. Customs research of the loading-completion documents (`bc_muat_status`) is not part of the gate.
- **Lock:** in `PEB_SUBMITTED` and `CLEARED_OUTBOUND` the backend refuses order edits, barge updates, Dokumen Pelengkap uploads and cancel. Percakapan stays open. Enforced server-side, not just by disabling buttons.
- **Dedicated routes:** `POST /:bookNumber/peb/submit` (Shipper) and `POST /:bookNumber/peb-decision` (Master), separate from the Form 3D `/decision` route, which stays `REQUESTED`-only.
- **Bea Cukai untouched:** `BO_IN_PIPELINE` already keeps any non-canceled order that entered the Kawasan Pabean, so these statuses do not remove a vessel from the Pengawasan pipeline. PEB is not added to Penelitian Tab 4/5.
- **Read side:** the Shipper dashboard counts both statuses on their own; both are in the Shipper chat inbox's always-visible set.
- **Beranda cards follow this decision.** "Vessel Menunggu Persetujuan Form 3D" = in the pipeline with no Form 3D `DISETUJUI`; "Vessel Sedang Proses Muat" = a Form 3D `DISETUJUI` and the order not yet `CLEARED_OUTBOUND`; "Mother Vessel Selesai Muat" = `CLEARED_OUTBOUND`. Izin Muat, Selesai Muat and their timestamps are kept unchanged (Laporan, cycle time, the PEB submit gate) but no longer decide card membership. Penelitian Tab 4/5 stays as an independent research page that no Beranda card reads; ADR-0015's "Selesai only once research is approved" is superseded on the Beranda.

## Considered Options

- **Second status axis** (keep `status = APPROVED`, add a `peb_status` like ADR-0011's `bc_muat_status`). Rejected: the user asked for the order's status itself to become Cleared Outbound, and a hidden second axis would leave the Shipping Order list saying `APPROVED` for a locked, cleared order. The cost is that every place that sorts or counts orders by status has to learn two new values.
- **Only `CLEARED_OUTBOUND` as a status, "submitted" derived from a timestamp.** Rejected: the lock and the Master decision both key on "submitted", and a derived state is easy to miss in a status check.
- **Route PEB through Bea Cukai Penelitian.** Rejected: that is a separate customs decision on a separate record (ADR-0011, ADR-0014); this one is the operator's.
