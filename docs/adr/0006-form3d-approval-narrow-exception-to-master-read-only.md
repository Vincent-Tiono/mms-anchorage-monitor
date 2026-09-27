# Form 3D approve/reject: one narrow write exception to Master read-only

**Status: superseded by ADR-0007** — the multi-stage status flow this ADR introduced (`FORM3D_REQUESTED`/`FORM3D_APPROVED`/`FORM3D_REJECTED`/`SUBMITTED`/`ONPROGRESS`/`DONE`/`CANCEL`) was collapsed back to a single Approve/Reject decision. The core idea — Master gets exactly one write action, gated by role, closing the audit gap via `review.form3DDecidedBy`/`form3DDecidedAt` — still holds; see ADR-0007 for the current status names and routes.

ADR-0002 chose Master User read-only-only for v1, specifically to avoid the impersonation/audit-trail complexity of letting Master act on a Customer's behalf. The Form 3D compliance check needs Master to actually decide something — approve or reject — and that decision has to land as a real status change on the Booking Order, not just be observed.

We carved out exactly one write action for Master: Approve/Reject on a Booking Order's Form 3D submission (`FORM3D_REQUESTED` → `FORM3D_APPROVED` or `FORM3D_REJECTED`). Every other control on the Master drill-down stays disabled, per ADR-0002's existing pattern (`boMasterView` disables all inputs/buttons). This is not a reopening of ADR-0002 — Master still cannot edit, submit, or upload on a Customer's behalf anywhere else.

The audit gap ADR-0002 was worried about is closed cheaply here because it doesn't need new infrastructure: Master accounts are already individual `users` rows with their own `id`/`name` (`backend/routes/auth.js`), and a Reject requires posting a message (the Percakapan thread) explaining why — so every write carries a `form3DDecidedBy`/`form3DDecidedAt` and, for rejects, a human-readable reason, at no extra schema cost beyond the existing `review` JSON column pattern.

Approving also cascades: every attached Form 3D row's `Valid` field flips to Valid in the same action (there is no separate per-row approve control). If a future feature needs Master to write on a Customer's behalf more broadly, that should be its own ADR with its own audit design — not an extension of this one.
