# Customer location
- Keep device GPS ephemeral and request it on entry; permission failure never creates a delivery destination, because a display-only map center must not be priced as the customer's address.
- Checkout keeps reverse-geocoded pin address separate from house details; changing pin or details clears confirmation, and only quotes keyed to the current point, outlet and subtotal may be paid, to prevent stale fares.
- Phone-first PIN entry uses customer-access for private lookup, login and one-use manager-issued activation/recovery codes; number/name alone never claims an existing member, preserving ownership without paid SMS.
- Customer screens use the shared navigation hook for browser/native history, and payment overlays close before navigating away, so Back returns to the previous screen.
- Welcome points come only from the claim_welcome_points RPC (once per member, amount from app_settings welcome.points), so clients cannot self-grant points.
- Customer menu category priority is stored in app_settings and read through the RLS-protected get_customer_category_order RPC; chips and sections share customer-category-order helpers so new categories remain visible and QR guests receive the same ordering.
- Customer quick sign-up uses phone+6-digit PIN as an auto-confirmed account keyed `<intl digits>@member.zegercoffee.com`, linked via ensure_pin_customer, which refuses to claim existing member rows because the phone is unverified.
