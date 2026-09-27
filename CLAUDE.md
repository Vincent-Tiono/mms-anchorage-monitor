# PDP Frontend Rules

## Dropdowns

Every dropdown (current and future) uses the standard PDP style: text-input-style trigger showing the selected value, opening a panel below it. If the dropdown has 5+ options, the panel includes a search bar (placeholder like "Cari negara...").

Implementation: `frontend/js/searchSelect.js` auto-enhances every `<select>` in the DOM into this style (search bar auto-added when real `<option>` count >= 5). Just write a normal `<select>` — no per-field custom widget code needed. Styles: `.pdp-ss-*` classes in `frontend/css/style.css`.

- To skip auto-enhancement for a specific `<select>` (rare), add `data-no-search-select` to it.
- `data-placeholder="..."` sets trigger text when nothing is selected (default "Pilih...").
- `data-search-placeholder="..."` sets the search input placeholder (default "Cari...").
- Options with `value=""` are treated as blank/placeholder and excluded from the count and the list.
- Multi-select: write a normal `<select multiple>` — it gets the same trigger/panel (search bar at 5+ options) as a checklist that stays open while ticking, plus "Pilih semua" / "Kosongkan". Read the result from `select.selectedOptions`. `data-noun="Shipper"` words the trigger ("Semua Shipper", "3 Shipper dipilih", "Tidak ada Shipper dipilih"). Code that sets `option.selected` directly must dispatch `change` so the trigger refreshes.

## File uploads

Every document upload (current and future) is capped at **5MB**.

- Frontend: `frontend/js/uploadLimit.js` globally intercepts every `<input type="file">` change (capture phase) and rejects oversized files before per-field handlers run. Just write a normal file input — no per-field size check needed.
- Backend: use `MAX_UPLOAD_BYTES` from `backend/lib/uploadSafety.js` as multer's `limits.fileSize`, and wrap the middleware in `uploadOrReject(...)` so the limit returns a JSON 400 ("Ukuran file maksimal 5MB."). Never hardcode a size.
- To change the cap, update both constants together.
