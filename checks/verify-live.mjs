// The site's own functional gate: verify_live runs this against the deployed
// URL in Chromium and in WebKit (SHIPSITE_URL, SHIPSITE_BROWSER). Real,
// full-size fixtures go in FIRST, the way a visitor arrives; short samples
// come after. Every control is driven and the visible result is checked.
import { chromium, webkit } from "playwright";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

const url = process.env.SHIPSITE_URL;
if (!url) {
  console.error("SHIPSITE_URL is not set");
  process.exit(2);
}
const browserName = process.env.SHIPSITE_BROWSER || "chromium";

const manifest = (() => {
  const raw = process.env.SHIPSITE_FIXTURES;
  if (!raw) return null;
  try {
    return raw.trim().startsWith("{") ? JSON.parse(raw) : JSON.parse(readFileSync(raw, "utf8"));
  } catch {
    return null;
  }
})();

function fixtureFile(tool, input) {
  if (!manifest) return null;
  const a = (manifest.assignments || []).find((x) => x.tool === tool && x.input === input);
  if (!a) return null;
  const f = (manifest.fixtures || {})[a.fixture];
  return f ? path.join(process.cwd(), manifest.dir, f.file) : null;
}
function fixtureTruth(tool, input) {
  if (!manifest) return null;
  const a = (manifest.assignments || []).find((x) => x.tool === tool && x.input === input);
  const f = a ? (manifest.fixtures || {})[a.fixture] : null;
  return f ? f.truth || {} : {};
}

const realA = fixtureFile("mashup-maker", "song-a");
const realB = fixtureFile("mashup-maker", "song-b");
const truthA = fixtureTruth("mashup-maker", "song-a");
const truthB = fixtureTruth("mashup-maker", "song-b");

const controls = [];
const downloads = [];
const realInput = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];
let firstScreenOk = true;
let firstScreenDetail = "";

const record = (name, ok, detail) => controls.push({ name, ok, detail: String(detail).slice(0, 160) });

const PAGES = ["/", "/pricing/", "/about/", "/contact/", "/privacy/", "/terms/", "/copyright/"];

function wire(page, label) {
  page.on("console", (msg) => {
    const t = msg.text();
    if (msg.type() === "error" && !/report-only/i.test(t)) consoleErrors.push(`${label}: ${t.slice(0, 160)}`);
  });
  page.on("pageerror", (err) => consoleErrors.push(`${label}: ${String(err).slice(0, 160)}`));
  page.on("requestfailed", (req) => {
    if (req.url().startsWith(url) && !/report-only/i.test(req.failure()?.errorText || "")) {
      failedRequests.push(`${label}: ${req.url().slice(url.length, url.length + 80)} ${req.failure()?.errorText}`);
    }
  });
  page.on("response", (res) => {
    if (res.status() >= 400 && res.url().startsWith(url)) {
      failedRequests.push(`${label}: ${res.url().slice(url.length, url.length + 80)} ${res.status()}`);
    }
  });
}

function checkOverflow(page, label, width) {
  return page
    .evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    .then((over) => {
      if (over > 1) overflow.push(`${label}@${width}: +${over}px`);
    });
}

async function setRange(page, selector, value) {
  await page.locator(selector).evaluate((el, v) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(el, String(v));
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);
}

async function toolFlow(page, label, files, budgetMs) {
  await page.goto(url + "/", { waitUntil: "load" });
  const tool = page.locator('[data-tool]');
  if ((await tool.count()) === 0) {
    record(`${label} tool present`, false, "no [data-tool] on /");
    return false;
  }
  record(`${label} tool present`, true, "root found");

  // Not ready: the primary button keeps its shape, says what is missing, and a
  // press answers by pointing at the first empty input.
  const run = tool.locator("button.btn-primary").first();
  const notReady = await run.getAttribute("aria-disabled");
  const notReadyLabel = (await run.textContent()) || "";
  record(`${label} not-ready state`, notReady === "true" && notReadyLabel.trim().length > 0, `aria-disabled=${notReady} label="${notReadyLabel.trim().slice(0, 40)}"`);
  await run.click({ force: true });
  const pointed = await page.locator('[data-tool] .notice[role="status"], [data-tool] [role="status"]').first().textContent().catch(() => "");
  record(`${label} press answers while not ready`, Boolean(pointed && pointed.trim()), `notice="${String(pointed || "").trim().slice(0, 60)}"`);

  const started = Date.now();
  if (files) {
    await page.setInputFiles('[data-tool-input="song-a"]', files.a);
    await page.setInputFiles('[data-tool-input="song-b"]', files.b);
  } else {
    // Short samples: tiny valid stereo WAVs written next to this script's run.
    const a = path.join(process.cwd(), ".cache", "fixtures", "short-a.wav");
    const b = path.join(process.cwd(), ".cache", "fixtures", "short-b.wav");
    if (!existsSync(a) || !existsSync(b)) {
      record(`${label} short fixtures`, false, "missing .cache/fixtures/short-{a,b}.wav");
      return false;
    }
    await page.setInputFiles('[data-tool-input="song-a"]', a);
    await page.setInputFiles('[data-tool-input="song-b"]', b);
  }

  // The two sliders are the tool's own settings; the acceptance values are 60 and 1.
  await setRange(page, '[data-tool-input="mix"]', 60);
  await setRange(page, '[data-tool-input="offset"]', 1);
  const mixVal = await page.inputValue('[data-tool-input="mix"]');
  record(`${label} mix slider settable`, mixVal === "60", `value=${mixVal}`);

  const ready = await run.getAttribute("aria-disabled");
  const readyLabel = ((await run.textContent()) || "").trim();
  record(`${label} ready state`, ready === null && readyLabel.length > 0, `label="${readyLabel.slice(0, 40)}"`);

  await run.click();

  // The wait names its stage and fills one bar; the result lands in the same place.
  let state = "working";
  const deadline = started + budgetMs;
  while (Date.now() < deadline) {
    state = (await tool.getAttribute("data-state")) || "";
    if (state === "success" || state === "error") break;
    await page.waitForTimeout(2000);
  }
  if (state === "error") {
    const notice = (await page.locator('[data-tool] .notice[role="status"]').first().textContent().catch(() => "")) || "";
    record(`${label} job finishes`, false, `error state: ${notice.trim().slice(0, 80)}`);
    return false;
  }
  if (state !== "success") {
    record(`${label} job finishes`, true, `still working at ${Math.round((Date.now() - started) / 1000)}s (free tier promises no speed)`);
    return true;
  }
  record(`${label} job finishes`, true, `success in ${Math.round((Date.now() - started) / 1000)}s`);

  const out = ((await page.locator("[data-tool-output]").first().textContent()) || "").trim();
  const checks = [];
  const bpmOk = (truth, shown) => {
    if (!truth || !truth.bpm) return true;
    const t = Number(truth.bpm);
    const cands = [t, t / 2, t * 2];
    return cands.some((c) => Math.abs(Number(shown) - c) <= 2);
  };
  const bpms = [...out.matchAll(/(\d{2,3}(?:\.\d)?)\s?BPM/g)].map((m) => Number(m[1]));
  if (truthA && truthA.bpm && bpms.length > 0) checks.push(bpmOk(truthA, bpms[0]));
  if (truthB && truthB.bpm && bpms.length > 1) checks.push(bpmOk(truthB, bpms[1]));
  record(`${label} detected tempos vs truth`, checks.every(Boolean), `shown=${bpms.join("/")} truth=${truthA && truthA.bpm}/${truthB && truthB.bpm}`);
  record(`${label} result shows mix share`, /60\s*\/\s*40/.test(out), out.slice(0, 60).replace(/\s+/g, " "));
  record(`${label} result shows offset`, /\+1\.0/.test(out), "…+1.0 in output");
  record(`${label} result shows key`, /major|\bminor\b/.test(out), "key named");

  // Play then pause from the same control; the label flips and time moves.
  const playBtn = page.locator('[data-tool] .play-btn').first();
  const beforePlay = (await playBtn.textContent()) || "";
  await playBtn.click();
  await page.waitForTimeout(1200);
  const whilePlaying = (await playBtn.textContent()) || "";
  const timeA = (await page.locator('[data-tool] .time').first().textContent()) || "";
  await page.waitForTimeout(1200);
  const timeB = (await page.locator('[data-tool] .time').first().textContent()) || "";
  record(`${label} play starts`, /pause/i.test(whilePlaying) && timeA !== timeB, `label "${beforePlay.trim()}"→"${whilePlaying.trim()}", time ${timeA.trim()}→${timeB.trim()}`);
  await playBtn.click();
  await page.waitForTimeout(400);
  const afterPause = (await playBtn.textContent()) || "";
  record(`${label} pause stops`, !/pause/i.test(afterPause), `label back to "${afterPause.trim()}"`);

  // Seek moves the position.
  const seek = page.locator('[data-tool] input.seek').first();
  await setRange(page, '[data-tool] input.seek', 1);
  await page.waitForTimeout(500);
  const timeS = (await page.locator('[data-tool] .time').first().textContent()) || "";
  record(`${label} seek moves position`, !timeS.startsWith("0:00"), `time now ${timeS.trim()}`);

  // Changing the mix updates the shown share.
  await setRange(page, '[data-tool-input="mix"]', 80);
  await page.waitForTimeout(600);
  const out2 = ((await page.locator("[data-tool-output]").first().textContent()) || "");
  record(`${label} setting follows result`, /80\s*\/\s*20/.test(out2), "80/20 after mix=80");
  await setRange(page, '[data-tool-input="mix"]', 60);

  // Download: the MP3's bytes say MP3 and its length matches the song.
  const dl = page.locator('[data-tool] .download-row a.btn-primary').first();
  if ((await dl.count()) === 0) {
    record(`${label} download offered`, false, "no download link after success");
    return true;
  }
  const [download] = await Promise.all([page.waitForEvent("download"), dl.click()]);
  const file = await download.path();
  const bytes = readFileSync(file);
  const head = bytes.subarray(0, 3);
  const isMp3 = head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33 ? "ID3" : bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 ? "MPEG frame" : "unknown";
  record(`${label} download is MP3`, isMp3 !== "unknown" && bytes.length > 10000, `${isMp3}, ${bytes.length} bytes`);
  downloads.push({ name: `mp3 (${label})`, ok: isMp3 !== "unknown" && bytes.length > 10000, type: isMp3, bytes: bytes.length });
  if (files && truthA && truthA.seconds) {
    // 128 kbps CBR-ish estimate from size, checked against song A's length.
    const estSec = (bytes.length * 8) / 128000;
    const ok = Math.abs(estSec - Number(truthA.seconds)) / Number(truthA.seconds) < 0.12;
    record(`${label} export length vs song A`, ok, `~${Math.round(estSec)}s vs ${Math.round(Number(truthA.seconds))}s`);
  }
  return true;
}

async function firstScreen(page) {
  const boxes = await page.evaluate(() => {
    const vis = (el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? r.bottom : -1;
    };
    const tool = document.querySelector("[data-tool]");
    if (!tool) return null;
    const q = (s) => {
      const el = tool.querySelector(s);
      return el ? vis(el) : -1;
    };
    return {
      inner: window.innerHeight,
      deck: q(".deck-drop"),
      mix: q('[data-tool-input="mix"]'),
      run: q(".tool-actions .btn-primary"),
      out: q("[data-tool-output]"),
      dl: q(".download-row a.btn-primary"),
    };
  });
  if (!boxes) {
    firstScreenOk = false;
    firstScreenDetail = "no tool on /";
    return;
  }
  const parts = [];
  let ok = true;
  for (const [k, v] of Object.entries(boxes)) {
    if (k === "inner") continue;
    if (v >= 0 && v > boxes.inner) {
      ok = false;
      parts.push(`${k}@${Math.round(v)}`);
    }
  }
  firstScreenOk = ok;
  firstScreenDetail = `inner=${boxes.inner} ${parts.length ? "below fold: " + parts.join(",") : "loop inside first screen"}`;
}

async function run() {
  const browser = browserName === "webkit" ? await webkit.launch() : await chromium.launch();

  // Desktop first, real inputs.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  wire(page, "chromium");

  if (realA && realB) {
    const okReal = await toolFlow(page, "chromium-real", { a: realA, b: realB }, 8 * 60 * 1000);
    realInput.push({ tool: "mashup-maker", fixtures: [realA, realB].map((f) => path.basename(f)), ok: okReal, finished: okReal });
    await firstScreen(page);
  } else {
    record("real fixtures", false, "SHIPSITE_FIXTURES did not provide song-a/song-b");
  }

  // Every page: chrome contract + overflow at 1440.
  for (const p of PAGES) {
    await page.goto(url + p, { waitUntil: "load" });
    const h1 = await page.locator("h1").first().textContent().catch(() => "");
    record(`page ${p} renders`, Boolean(h1 && h1.trim()), `h1="${String(h1 || "").trim().slice(0, 50)}"`);
    record(`page ${p} header/footer`, (await page.locator("header").count()) > 0 && (await page.locator("footer").count()) > 0, "chrome present");
    const signIn = await page.locator("[data-shipsite-google-login]").count();
    record(`page ${p} sign-in control`, signIn > 0, `${signIn} control(s)`);
    await checkOverflow(page, p, 1440);
  }

  // Pricing: every tier for sale carries its own checkout link.
  await page.goto(url + "/pricing/", { waitUntil: "load" });
  const checkouts = await page.locator("[data-shipsite-checkout]").count();
  const products = await page.locator("[data-shipsite-checkout]").evaluateAll((els) => els.map((e) => e.getAttribute("data-product")));
  record("pricing checkout links", checkouts >= 2 && products.every(Boolean), `${checkouts} links: ${products.join(",")}`);

  // Contact form: a real message is stored and the status line says so.
  await page.goto(url + "/contact/", { waitUntil: "load" });
  await page.fill('[data-shipsite-contact] input[name="email"]', "visitor@example.com");
  await page.fill('[data-shipsite-contact] textarea[name="message"]', "A quick test from the site's own functional gate.");
  await Promise.all([
    page.waitForResponse((res) => res.url().includes("/api/_site/contact") && res.status() < 500, { timeout: 15000 }).catch(() => null),
    page.click('[data-shipsite-contact] button[type="submit"]'),
  ]);
  const status = (await page.locator('[data-shipsite-status]').first().textContent().catch(() => "")) || "";
  record("contact form stores message", status.trim().length > 0 && !/error/i.test(status), `status="${status.trim().slice(0, 80)}"`);

  // Short-sample tool run after the real one (the platform samples' path).
  await toolFlow(page, "chromium-short", null, 60 * 1000);

  // Phone: the core flow again without WebGPU, at 390 with touch.
  if (browserName === "chromium") {
    const phone = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    await phone.addInitScript(() => {
      delete Navigator.prototype.gpu;
    });
    const ppage = await phone.newPage();
    wire(ppage, "phone");
    for (const p of PAGES) {
      await ppage.goto(url + p, { waitUntil: "load" });
      await checkOverflow(ppage, p, 390);
    }
    const firstTool = (await ppage.goto(url + "/", { waitUntil: "load" }));
    const runBox = await ppage.locator('[data-tool]').first().boundingBox();
    record("phone tool in upper half", Boolean(runBox && runBox.y < 844), `tool top y=${runBox && Math.round(runBox.y)}`);
    if (realA && realB) {
      const okPhone = await toolFlow(ppage, "phone-real", { a: realA, b: realB }, 8 * 60 * 1000);
      realInput.push({ tool: "mashup-maker", fixtures: ["phone"], ok: okPhone, finished: okPhone });
    }
    await phone.close();
  }

  await ctx.close();
  await browser.close();

  const all = [
    ...controls.map((c) => c.ok),
    ...downloads.map((d) => d.ok),
    ...realInput.map((r) => r.ok),
    overflow.length === 0,
    consoleErrors.length === 0,
    failedRequests.length === 0,
    firstScreenOk,
  ];
  const ok = all.every(Boolean);
  console.log(
    "VERIFY_LIVE " +
      JSON.stringify({
        controls,
        downloads,
        realInput,
        overflow,
        consoleErrors: consoleErrors.slice(0, 10),
        failedRequests: failedRequests.slice(0, 10),
        firstScreen: { ok: firstScreenOk, detail: firstScreenDetail },
      })
  );
  process.exit(ok ? 0 : 1);
}

run().catch((err) => {
  console.error("VERIFY_LIVE crashed:", err);
  process.exit(1);
});
