# PDP (Port/Anchorage Digital Platform)

Booking, documents, and vessel-operation tracking for an anchorage. Each Customer manages their own data; a Master User (the anchorage owner or their staff) monitors all Customers' data read-only.

## Language

**Customer**:
A tenant organization that logs in and fills its own data — company profile, documents, vessel plans, barges, booking orders. Same entity as the "Company" tables already in code (`company_general_info` and siblings); "Customer" is the canonical domain term going forward, "Company" is legacy table naming for the same thing.
_Avoid_: Company (as a separate concept from Customer), Client, Tenant, Account.

**Master User**:
A role held by the anchorage owner (or staff granted the role) that can view every Customer's data across the system, read-only, through a separate interface from the Customer-facing app.
_Avoid_: Admin, Super User.

**Vessel**:
A ship owned/registered by a Customer. Tracked as its own entity in `booking_order_vessels` (name, GRT, flag, IMO, dimensions...), but that table has no relation to Barge — see [[Barge]]. The "Has Barges as children" FK relationship described in earlier drafts has not been built.
_Avoid_: Ship (informal only).

**Barge**:
A tugboat+barge trip attached to a Booking Order, carrying its own cargo plan and schedule (Departure Time, ETA, LHV/COA files). _Not_ a real entity today — no table, no FK to Vessel. Stored as a free-text object inside the Booking Order's `review.barges[]` JSON array (`backend/routes/bookingOrder.js`, `frontend/js/bookingOrder.js`). The "child entity with FK to Vessel" model described in earlier drafts of this doc was aspirational and has not been built.

**Operation**:
A voyage/port-call record for a Customer (arrival/departure, cargo, tugboat/barge in transit). Currently disabled/hidden from the app's navigation (`frontend/index.html`, commented out). Stores vessel and barge names as free-text columns (`nama_kapal_barge`, `gt_barge`...), not FKs — same gap as [[Vessel]] and [[Barge]]. The only place in the app with real `DATETIME` columns for arrival/departure, unlike Booking Order's `dd-MM-yyyy` string dates.

**Booking Order**:
A Customer's request to book cargo space. Has a real backend (`backend/routes/bookingOrder.js`, `booking_orders` MySQL table) — this supersedes the "frontend-only mock data with no backend" note in ADR 0004; that ADR's reasoning is now stale. Top-level columns hold the list fields (status, vessel, eta as a `dd-MM-yyyy` string, etc.); richer per-order data (etd, lay can, barge trips, partner/surveyor info) lives in the `detail` and `review` JSON columns. Exposed read-only to the Master User (Shipping Order tab).

**Shipping Instruction**:
A reference document a Customer attaches to a Booking Order, identified by a free-text Shipping Instruction Number the Customer enters themselves. Number, Consignee, Notify Party, and the file are all required at add time — at least one Shipping Instruction row is mandatory on the Order Tunggal / Tambah form.

**Form 3D**:
A compliance document a Customer attaches to a Booking Order, identified by a DP Number plus an uploaded file — both required at add time, and at least one Form 3D row is mandatory on the Order Tunggal / Tambah form. Its **Valid** status is not set by the Customer — it defaults to Pending on add and is judged later by the Master User.
_Avoid_: letting "Valid" mean self-declared/checkbox — it is always Master-User-decided.

**Document**:
A per-Customer compliance file of a given type (license, permit, etc.). Each Customer holds their own copy per document type.

**FLF (Floating Loading Facility)**:
The floating/barge-mounted coal transshipment rig at the anchorage that discharges coal from a [[Barge]] into a Mother Vessel's hold (grab-crane, conveyor, weighbridge stages). Introduced for the Discharge Monitoring (CCTV) module — a Master-only mock surveillance dashboard, not a real camera integration.

**Mother Vessel**:
The receiving [[Vessel]] in a discharge operation, referenced by this name only when describing its cargo-receiving role at the FLF. Same entity as Vessel — not a separate concept.
_Avoid_: treating "Mother Vessel" as its own entity distinct from Vessel.
