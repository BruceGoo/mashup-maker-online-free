-- Shared fulfilment dedupe for Stripe events. Both /api/pay/webhook (verified
-- against STRIPE_WEBHOOK_SECRET) and the platform relay /api/pay/relay
-- (verified in lib/shipsite-relay.mjs) call fulfillStripeEvent, which marks
-- each processed event here: one row per Stripe event id, plus the order's
-- business-effect key (purchase per checkout order, refund per refund id) so
-- a retry over the other path never grants twice.
CREATE TABLE IF NOT EXISTS shipsite_fulfilled_events (
  event_id TEXT PRIMARY KEY,
  effect_key TEXT NOT NULL,
  fulfilled_at TEXT NOT NULL
);
