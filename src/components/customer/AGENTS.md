# Customer location
- Keep device GPS ephemeral and request it on entry; permission failure never creates a delivery destination, because a display-only map center must not be priced as the customer's address.
- Checkout keeps reverse-geocoded pin address separate from house details; changing pin or details clears confirmation, and only quotes keyed to the current point, outlet and subtotal may be paid, to prevent stale fares.
- Phone-first PIN entry uses customer-access for private lookup, login and one-use manager-issued activation/recovery codes; number/name alone never claims an existing member, preserving ownership without paid SMS.
- Customer screens use the shared navigation hook for browser/native history, and payment overlays close before navigating away, so Back returns to the previous screen.- Welcome points come only from the claim_welcome_points RPC (once per member, amount from app_settings welcome.points), so clients cannot self-grant points.
