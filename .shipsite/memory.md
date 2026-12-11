# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
- 2026-12-03 · Funnel events purchase, refund, checkout_started, checkout_completed are Worker-only: recordWorkerEvent writes them in backend/api.mjs at the moment each happens, and POST /api/_site/events deliberately refuses those nam — why: A payment a page claims is no payment; the 400 on those names is the design, not a bug a later run should "fix". (from run_2a32e68a-edc)
- 2026-12-02 · Maker chose write_prd: No feature, plan, price or free-first decision changes. Only the processing-location (privacy) fact is corrected and scoped, so every page and the fact sheet st — why: QA blocked on two content:site-fact-conflict findings, and the diff-3 differentiator ("音频不上传服务器") is only partial because the privacy story is stated two contradictory ways. The plan's own contracts already agree on the truth (backend-contr (from run_63c9d7a9-65f-infra-qa)
- 2026-12-02 · Canonical privacy fact, always stated scoped (never blanket): the FREE mix runs entirely in the visitor's browser and neither file is ever uploaded; only Pro's cloud stem separation uploads — to the separation provider ( — why: QA run_63c9d7a9-65f blocked on two site-fact-conflict findings: the plan's fact sheet row said free files go to a server while the tester proved two 150 s files mixed and exported with zero upload; /about/ argued with itself ("nothing is uploaded" beside "runs (from run_63c9d7a9-65f-infra-qa)
- 2026-12-02 · Free-first launch: no checkout control and no sign-in UI anywhere. Paid plans on /pricing/ render as a quiet "Coming soon" (.plan-soon) with no /api/pay/checkout link; the header's AuthButton renders nothing while google — why: free_first_entry_points blocks any data-shipsite-checkout control while the site launches free first; a dead sign-in button would promise an account the site cannot create yet. (from run_63c9d7a9-65f)

## Open issues
- 2026-12-09 · RESOLVED (was open 2026-12-03): migrations/0002_events.sql (shipsite_events) is applied to remote preview AND production D1; POST /api/_site/events deployed and curl-verified (200 valid, 400 worker_only_event, 400 bad_na — why: The earlier run lacked a Cloudflare credential; a later repair run applied the migration with wrangler d1 migrations apply DB --env preview/--env production --remote and verified the route on the dev Worker, so no later run should re-chase it. (from run_51719797-fdf)
- 2026-12-03 · migrations/0002_events.sql is NOT yet applied to the remote D1 databases (preview f2fb35ea…, production c1da833d…) — this session had no Cloudflare credential. Next credentialed run: `npx wrangler d1 migrations apply DB  — why: wrangler.toml records DB for both envs with migrations_dir, but nothing applies migrations during deploy; the runtime fallback covers table creation, yet the migration should still be applied so schema and deploy record agree. (from run_2a32e68a-edc)
- 2026-12-03 · migrations/0002_events.sql (shipsite_events) is not yet applied to the remote preview/production D1 — no Cloudflare credential was available this run. The Worker's ensureEventsTable self-creates the exact same table on f — why: Env had no CLOUDFLARE_API_TOKEN / dev Worker all session; run_qa_checks could not deploy and remote d1 migrations apply was impossible. (from run_2a32e68a-edc)

## Lessons
- 2026-12-10 · Remote D1 shipsite_contact_messages schema is (id TEXT PK, path TEXT, payload TEXT JSON {name,email,message}, created_at INTEGER); shipsite_events is (id, name, path NOT NULL DEFAULT '', props, occurred_at TEXT ISO, sid  — why: Run's contact/events 500s ("no such column") came from handlers written against a schema the remote DB never had; Worker also self-creates shipsite_events with this exact shape on first write, so migrations/0002_events.sql and runtime must agree. (from run_bcdad2a3-e09)
- 2026-12-03 · QA's tool-smoke builds its miniflare D1 only from db/schema.sql — every table the Worker writes must exist there; migrations/ alone is not enough. Keep db/schema.sql mirrored with migrations/*.sql (header in the file say — why: The events route 500'd in the build check ("page and API disagree") because shipsite_usage_quotas lived only in migrations/0001_init.sql; writing db/schema.sql + making quota metering best-effort in siteEvent() fixed it. (from run_2a32e68a-edc)
- 2026-12-02 · Every entry in content/*.json "ctas" arrays must carry an "href" (even a non-rendered one like /pricing/): the platform QA probe reads cta.href and calls .startsWith on it. — why: Href-less "Coming soon" entries made shipsite-check crash with "Cannot read properties of undefined (reading 'startsWith')" in qa-deterministic-probe.generated.mjs promisedCtaHrefs. (from run_63c9d7a9-65f)
- 2026-12-02 · free_first_entry_points fires on the content CONTRACT, not only rendered markup: while the site is free-first, no CTA in content/*.json may carry action/product/provider checkout fields even if no component renders it; p — why: Round 3: source and dist/ had zero data-shipsite-checkout and the live preview served none, yet the gate still fired — the two action:"checkout" entries in content/pricing.json were the control it saw. Removing them cleared it. (from run_63c9d7a9-65f)
- 2026-12-02 · SiteChrome.tsx is a client component: SiteHeader takes optional currentPath and resolves aria-current from usePathname() (currentPath override, route.path fallback). AuthButton.tsx must exist beside it (imported at line  — why: site_chrome_contract names these two rules every round, and the tree shipped without AuthButton.tsx once. (from run_63c9d7a9-65f)
- 2026-12-02 · Fact-bearing sentences in content/*.json must be the approved copy-freeze wording word for word. The /about/ drift (a free-tier "never leaves the browser" sentence next to an unqualified "runs on the site's server" sente — why: Build check failed 3+ rounds on /about/ until both bodies were restored to copy-freeze.md's approved sentences. (from run_63c9d7a9-65f)
