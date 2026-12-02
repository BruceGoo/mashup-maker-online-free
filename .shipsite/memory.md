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
- 2026-12-02 · Free-first launch: no checkout control and no sign-in UI anywhere. Paid plans on /pricing/ render as a quiet "Coming soon" (.plan-soon) with no /api/pay/checkout link; the header's AuthButton renders nothing while google — why: free_first_entry_points blocks any data-shipsite-checkout control while the site launches free first; a dead sign-in button would promise an account the site cannot create yet. (from run_63c9d7a9-65f)

## Open issues
_(none yet)_

## Lessons
- 2026-12-02 · SiteChrome.tsx is a client component: SiteHeader takes optional currentPath and resolves aria-current from usePathname() (currentPath override, route.path fallback). AuthButton.tsx must exist beside it (imported at line  — why: site_chrome_contract names these two rules every round, and the tree shipped without AuthButton.tsx once. (from run_63c9d7a9-65f)
- 2026-12-02 · Fact-bearing sentences in content/*.json must be the approved copy-freeze wording word for word. The /about/ drift (a free-tier "never leaves the browser" sentence next to an unqualified "runs on the site's server" sente — why: Build check failed 3+ rounds on /about/ until both bodies were restored to copy-freeze.md's approved sentences. (from run_63c9d7a9-65f)
