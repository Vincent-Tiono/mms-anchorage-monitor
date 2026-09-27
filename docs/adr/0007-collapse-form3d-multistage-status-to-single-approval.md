# Collapse the Form 3D multi-stage status flow to a single Approve/Reject

ADR-0006's `EDITING → REQUESTED → FORM3D_REQUESTED → FORM3D_APPROVED|FORM3D_REJECTED → SUBMITTED → ONPROGRESS → DONE|CANCEL` chain was cut back down one day after shipping: Booking Order now only has `EDITING`, `REQUESTED`, `APPROVED`, `REJECTED`, `CANCELED`. The Master's one write action still lands on a `REQUESTED` order at `POST /:bookNumber/decision` (renamed from `/form3d-decision`), but it's the terminal decision — there is no post-approval fulfillment tracking (`SUBMITTED`/`ONPROGRESS`/`DONE`) in the status field anymore.

Rejected orders stay resubmittable, but the mechanism changed: instead of the order auto-unlocking in place, the Customer reopens it in the Order Tunggal Edit form, and clicking Save or Next Step there explicitly resets status to `EDITING` before resubmitting back to `REQUESTED`. `APPROVED` and `CANCELED` are both dead ends with no further transition.

`REQUESTED` orders are not locked either: the Customer can edit and save a pending order directly from the Booking Order Review page, same as `EDITING`. Plain Save always resets it to `EDITING` (must click Submit Request again); Submit Request re-validates and re-sends `REQUESTED` straight away with the new data. Either way Master only ever decides on whatever data is on the row at decision time (`POST /:bookNumber/decision`) — no separate lock is needed.

`DELETE /:bookNumber` was removed and replaced with `POST /:bookNumber/cancel`: a Booking Order is never hard-deleted once created, only soft-canceled (status → `CANCELED`, row kept), and only reachable from `EDITING` or `REQUESTED`.
