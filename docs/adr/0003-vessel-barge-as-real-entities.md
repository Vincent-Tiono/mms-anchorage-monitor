# Normalize Vessel and Barge into real entities

`operation` and `vessel_scheduler` store vessel/barge identity as free-text columns (`nama_kapal_tugboat`, `nama_kapal_barge`, `nama_vessel`) with no relation between them — a barge is just a sibling string field next to a vessel's name, not a child of it. The Master dashboard's "barges per vessel" requirement can't be answered from free text: matching by string value is fragile (a typo silently breaks the grouping) and there's no way to enumerate a vessel's barges independent of any specific operation record.

We introduce real `vessel` and `barge` tables (barge FK → vessel), each owned by a Customer, and FK both `operation` and `vessel_scheduler` to them instead of storing names as text. This is a genuine trade-off against leaving the schema as-is and computing groupings by string match at query time — we chose correctness and a stable registry over avoiding a data migration, since "barges per vessel" was the explicit ask.
