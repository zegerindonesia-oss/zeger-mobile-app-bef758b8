# Receipt settings
- Printer and receipt-design saves merge only their own fields against the latest branch configuration and cache only confirmed writes, preventing stale editors from overwriting WhatsApp templates.
- Keep the cashier POS presentation isolated in reusable `pos-*` semantic classes and shared UI variants, so visual changes never alter transaction, access, inventory, or payment logic.
- POS layout is touch-first: phones (<md) use full catalog + bottom cart drawer, tablets/desktop use split view; install support is manifest-only (no service worker) to keep previews safe.
- POS reports (/pos/reports) and cashier cash/shift tools (/pos/cashier) are full pages inside POSPageShell so the sidebar stays visible.

- POS shift reports use shared responsive column tracks and touch-friendly history cards below wide desktop; report calculations, permissions and close-shift writes stay unchanged so mobile layout never changes financial data.
