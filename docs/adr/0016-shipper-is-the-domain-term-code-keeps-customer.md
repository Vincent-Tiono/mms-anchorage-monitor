# "Shipper" is the domain and UI term; code and DB keep `customer`

The tenant organization was called **Customer** in the glossary and in code (`customer_id`, `customers`, `customerName`, `masterDrillInto(MASTER_VIEW_CUSTOMER_ID…)`), while the Master UI called the same party **Pelanggan**, **Perusahaan** or **Customer** depending on the screen. We picked one word: **Shipper**. CONTEXT.md, every user-visible label (Master Beranda, Discharge Monitoring, vessel calendar filter/popover, Booking Order breadcrumb) and code comments now say Shipper. "Customer", "Pelanggan" and the former "Shipper is a distinct party" caveat are gone from the glossary.

We deliberately did **not** rename identifiers, table/column names or routes. `customer_id` is the multi-tenancy key (ADR-0001) on almost every table and in every scoped query; renaming it is a wide, risky migration that users never see, and it is hard to undo once other data and scripts depend on the new name. So a reader will find `customer_id` in code and "Shipper" everywhere else; that is intended, not drift.

Kept as-is on purpose: **Eksportir** (regulator term on Bea Cukai reports and columns from the customer's deck — a Shipper is always the exporter, see the glossary), and **Perusahaan** as the Shipper-side nav group and "Informasi Perusahaan" (that section is the Shipper's own company profile, not a name for the party).

ADRs 0001–0015 still say "Customer"; they record decisions as made and are not rewritten.
