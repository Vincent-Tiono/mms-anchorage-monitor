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
A ship owned/registered by a Customer, tracked as its own entity (not free text). Has Barges as children.
_Avoid_: Ship (informal only).

**Barge**:
A vessel that belongs to a parent Vessel, owned by a Customer. Modeled as a child entity with a foreign key to its Vessel.

**Operation**:
A voyage/port-call record for a Customer (arrival/departure, cargo, tugboat/barge in transit). Foreign-keyed to the Vessel/Barge entities rather than storing their names as free text.

**Booking Order**:
A Customer's request to book cargo space. Currently frontend-only mock data with no backend — out of scope for Master User monitoring until it has a real backend.

**Shipping Instruction**:
A reference document a Customer attaches to a Booking Order, identified by a free-text Shipping Instruction Number the Customer enters themselves. The file is optional at add time (can be attached later).

**Form 3D**:
A compliance document a Customer attaches to a Booking Order, identified by a DP Number plus an uploaded file. Its **Valid** status is not set by the Customer — it defaults to Pending on add and is judged later by the Master User.
_Avoid_: letting "Valid" mean self-declared/checkbox — it is always Master-User-decided.

**Document**:
A per-Customer compliance file of a given type (license, permit, etc.). Each Customer holds their own copy per document type.

**FLF (Floating Loading Facility)**:
The floating/barge-mounted coal transshipment rig at the anchorage that discharges coal from a [[Barge]] into a Mother Vessel's hold (grab-crane, conveyor, weighbridge stages). Introduced for the Discharge Monitoring (CCTV) module — a Master-only mock surveillance dashboard, not a real camera integration.

**Mother Vessel**:
The receiving [[Vessel]] in a discharge operation, referenced by this name only when describing its cargo-receiving role at the FLF. Same entity as Vessel — not a separate concept.
_Avoid_: treating "Mother Vessel" as its own entity distinct from Vessel.
