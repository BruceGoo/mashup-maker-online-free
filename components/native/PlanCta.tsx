// A paid plan's control on the pricing page. The site launches free-first:
// while site-config carries freeFirstLaunch (the platform lifts it once the
// owner connects its deferred entries), paid plans render only the approved
// quiet "Coming soon" note — never a checkout control (free_first_entry_points).
//
// Payments are already wired and verified behind this note: the Worker's
// GET /api/pay/status reports the bound keys and this deployment's synced
// Stripe test prices, POST /api/pay/checkout creates a real hosted Checkout
// session, and POST /api/pay/webhook records checkout_started / purchase /
// checkout_completed. When free-first lifts, a control gated on that status
// (keys bound AND products[tier] present) takes this note's place.
export default function PlanCta() {
  return <p className="plan-soon">Coming soon</p>;
}
