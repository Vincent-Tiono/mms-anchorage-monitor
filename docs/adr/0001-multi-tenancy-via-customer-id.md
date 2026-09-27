# Retrofit multi-tenancy via customer_id and middleware scoping

The app was built single-tenant: `operation`, `vessel_scheduler`, and `company_documents` have no owner column, and every logged-in user already reads/writes one shared dataset. Adding a Master User who monitors all Customers required first turning this into a real multi-tenant system rather than just adding a new view.

We add a `customer_id` foreign key to every Customer-owned table and enforce scoping centrally in middleware — it auto-injects `WHERE customer_id = req.user.customer_id` on every query, bypassed only when `role = master`. We rejected per-route manual scoping: every existing route currently has zero filtering, so relying on each route to remember its own `WHERE` clause risks a data leak across customers the first time someone forgets one.

Existing data (the single `company_general_info` id=1 row and all rows in `operation`/`vessel_scheduler`/`company_documents`) is migrated to one designated Customer, since it's real production data, not disposable dev fixtures.
