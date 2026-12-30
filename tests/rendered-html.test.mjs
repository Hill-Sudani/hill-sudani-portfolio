import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import test, { after, before } from "node:test";

const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const nextBin = path.join(projectRoot, "node_modules", "next", "dist", "bin", "next");
const port = 43127;
let server;

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/`);
      if (response.ok) return;
    } catch {
      // The production server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Next.js test server did not become ready.");
}

const read = (rel) => readFile(path.join(projectRoot, rel), "utf8");
const page = async () => (await fetch(`http://127.0.0.1:${port}/`)).text();

before(async () => {
  server = spawn(
    process.execPath,
    [nextBin, "start", "--hostname", "127.0.0.1", "--port", String(port)],
    { cwd: projectRoot, stdio: "ignore", windowsHide: true },
  );
  await waitForServer();
});

after(() => {
  server?.kill();
});

/* ========================================================================== */
/* Content                                                                    */
/* ========================================================================== */

test("server-renders all five projects with the arc in build order", async () => {
  const html = await page();

  const order = [
    "nn-from-scratch",
    "cuda-matmul",
    "induction-heads",
    "qlora-finetuning",
    "stat-arb-kalman",
  ];

  let cursor = -1;
  for (const slug of order) {
    const at = html.indexOf(`id="${slug}"`);
    assert.ok(at > -1, `${slug} is missing from the rendered page`);
    assert.ok(at > cursor, `${slug} is out of arc order`);
    cursor = at;
  }
});

test("states the handoffs that make the arc one line of work", async () => {
  const html = await page();

  // Connection strengths are described honestly, and differently.
  assert.match(html, /Shared code/);
  assert.match(html, /Method transferred, code did not/);
  assert.match(html, /Question handed forward/);
  // stat-arb is framed as its own discipline and kept separate from the arc,
  // rather than folded into it — or apologised for to the quant readers it is for.
  assert.match(html, /Quantitative research/);
  assert.match(html, /Separate from the arc/);
});

test("every displayed metric matches its artifact", async () => {
  const html = await page();

  for (const value of [
    "97.01%", // nn-from-scratch artifacts/metrics.json test_accuracy 0.9701
    "6.04×", // 1 / 0.1656307350714163
    "14.4%", // benchmark_results.csv tiled_percent_of_cublas @ N=4096
    "99.98%", // two_layer_ablation.json 0.99981689453125
    "0.09%", // two_layer_ablation.json 0.00091552734375
    "25.62%", // architecture_comparison.json 0.2562255859375
    "12.74", // gpt2-medium_lora.json val_ppl
    "5766 MB", // gpt2_full.json torch_reserved_peak_mb
    "10.4%", // strategy_summary.csv deflated_sharpe_probability
    "0.184", // strategy_summary.csv static net sharpe
    "2,000", // permutation_summary.csv permutations
  ]) {
    assert.ok(html.includes(value), `metric ${value} is missing from the page`);
  }
});

test("numbers and the name read correctly without JavaScript", async () => {
  const html = await page();
  const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));

  // Every count-up ships its real value, not a zeroed placeholder.
  const tiles = [
    ...main.matchAll(/countup-ghost">([^<]*)<\/span><span[^>]*countup-live">([^<]*)</g),
  ];
  assert.equal(tiles.length, 15);
  for (const [, final, live] of tiles) assert.equal(live, final);

  // Adjacent elements need real whitespace: crawlers, copy-paste and resume
  // parsers read "HillSudani" and "r=136,864" (r=1 beside 36,864) otherwise.
  const text = main.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, "");
  assert.match(text, /Hill Sudani/);
  assert.doesNotMatch(text, /HillSudani|136,864/);

  assert.match(html, /<noscript><style>\.overture\{display:none\}/);
});

test("shows the phase 2 Qwen results as measured", async () => {
  const html = await page();
  // qlora-finetuning/phase2_colab/results/runs/*.json, aggregated over seeds for 3B.
  for (const value of ["0.840 ± 0.001", "0.828 ± 0.017", "0.862", "10,203 MB", "5,076 MB", "11,076 MB"]) {
    assert.ok(html.includes(value), `phase 2 value ${value} is missing`);
  }
});

test("does not misstate the induction-heads chance level", async () => {
  const html = await page();

  // Vocabulary chance is 1/32. A "25% chance" line previously implied the
  // one-layer control performed at chance, which the repo explicitly denies.
  assert.match(html, /3\.125%/);
  assert.ok(
    !/25% chance/.test(html),
    "the page still claims a 25% chance level for a 32-token vocabulary",
  );
});

/* ========================================================================== */
/* Design system conformance                                                  */
/* ========================================================================== */

test("motion tokens are defined once and mirrored in JS", async () => {
  const tokens = await read("app/tokens.css");
  const motion = await read("app/motion.ts");

  for (const token of [
    "--ease-out",
    "--dur-1",
    "--dur-5",
    "--travel-md",
    "--stagger-base",
  ]) {
    assert.ok(tokens.includes(token), `${token} missing from tokens.css`);
  }

  // The easing family must agree across CSS and JS.
  assert.match(tokens, /--ease-out:\s*cubic-bezier\(0\.16,\s*1,\s*0\.3,\s*1\)/);
  assert.match(motion, /out:\s*\[0\.16,\s*1,\s*0\.3,\s*1\]/);
});

test("uses exactly one easing family and no bare CSS easing keywords", async () => {
  const css = await read("app/globals.css");

  const beziers = [
    ...new Set([...css.matchAll(/cubic-bezier\([^)]+\)/g)].map((m) => m[0])),
  ];
  assert.deepEqual(
    beziers,
    [],
    `globals.css must reference easing only through tokens, found: ${beziers}`,
  );

  // Strip var(--token) references before scanning: the token name "--ease-out"
  // contains the substring "ease-out", so a naive scan flags every correct
  // declaration. What we are hunting is a bare keyword used as a timing value.
  const keywords = new Set(["ease", "ease-in", "ease-out", "ease-in-out", "linear"]);
  const bare = [...css.matchAll(/transition:\s*([^;]+);/g)]
    .map((m) => m[0])
    .filter((decl) =>
      decl
        .replace(/var\(--[^)]*\)/g, " TOKEN ")
        .split(/[\s,]+/)
        .some((word) => keywords.has(word)),
    );
  assert.deepEqual(bare, [], `bare easing keywords found: ${bare}`);
});

test("keeps colour in tokens and accents in one family", async () => {
  const tokens = await read("app/tokens.css");
  const css = await read("app/globals.css");

  // The base must stay tinted. An untinted neutral near-black is the default
  // dark-mode background, and reading as a default is most of what makes a
  // dark site look generated.
  assert.match(tokens, /--surface-void:\s*#0e0c09/i);

  // Accents are computed at ONE lightness and ONE chroma; only hue varies.
  // A new accent at a different lightness would break the hierarchy.
  for (const [name, hex] of [
    ["--signal", "#c8ae71"],
    ["--null", "#e19f8a"],
    ["--trace", "#9bb4ce"],
  ]) {
    assert.match(
      tokens,
      new RegExp(`${name}:\\s*${hex}`, "i"),
      `${name} drifted from the Archive palette`,
    );
  }

  // Components consume tokens. Only one literal colour may remain in the
  // stylesheet — the grain tint, a one-off texture value with no semantic
  // role for a token to name. The scrolled header used to be the second; it is
  // now --surface-header.
  const allowed = new Set(["rgba(234, 229, 221, 0.028)"]);
  // Comments are stripped first: this rule is about what the stylesheet
  // DECLARES, and a comment recording a measured contrast ratio is
  // documentation, not a hardcoded colour. Without this, writing down why a
  // value was chosen would fail the test that it was chosen correctly.
  const declarations = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const literals = [...declarations.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g)]
    .map((m) => m[0])
    .filter((c) => !allowed.has(c));
  assert.deepEqual(literals, [], `hardcoded colours in globals.css: ${literals}`);
});

test("never transitions a layout-triggering property", async () => {
  const css = await read("app/globals.css");

  const banned = [
    "width",
    "height",
    "top",
    "right",
    "bottom",
    "left",
    "margin",
    "padding",
    "padding-left",
    "border-width",
    "font-size",
    "line-height",
  ];

  for (const match of css.matchAll(/transition:\s*([^;]+);/g)) {
    const decl = match[1];
    for (const prop of banned) {
      assert.ok(
        !new RegExp(`(^|,)\\s*${prop}\\s`).test(decl),
        `transition animates layout-triggering "${prop}": ${match[0]}`,
      );
    }
  }
});

test("reduced motion is a variant, not a kill switch", async () => {
  const tokens = await read("app/tokens.css");
  const css = await read("app/globals.css");

  const block = tokens.slice(tokens.indexOf("prefers-reduced-motion"));
  // Travel collapses...
  assert.match(block, /--travel-md:\s*0px/);
  // ...durations compress rather than zeroing...
  assert.match(block, /--dur-3:\s*320ms/);
  // ...and stagger is deliberately untouched, so the sequence survives.
  assert.ok(
    !/--stagger-(tight|base|loose):/.test(block),
    "reduced motion must not override stagger — the choreography order is the point",
  );

  assert.ok(
    !/animation-duration:\s*0\.01ms/.test(css + tokens),
    "reduced motion is implemented as a blanket disable",
  );
});

test("resolves reduced motion in exactly one place", async () => {
  const files = [
    "app/components/Hero.tsx",
    "app/components/Reveal.tsx",
    "app/components/Metric.tsx",
    "app/components/Interactive.tsx",
    "app/components/ArcSpine.tsx",
    "app/components/Thesis.tsx",
    "app/components/ScrollProgress.tsx",
  ];

  for (const file of files) {
    const source = await read(file);
    assert.ok(
      !source.includes("useReducedMotion"),
      `${file} calls useReducedMotion directly — it must go through useMotionTokens`,
    );
  }

  assert.match(await read("app/hooks/useMotionTokens.ts"), /useReducedMotion/);
});

test("heavy animation libraries stay out of the initial bundle", async () => {
  const arcIntro = await read("app/components/ArcIntro.tsx");
  const smooth = await read("app/components/SmoothScroll.tsx");

  // Static top-level imports would pull these into the initial bundle.
  assert.ok(!/^import .*"gsap"/m.test(arcIntro), "GSAP is statically imported");
  assert.ok(!/^import .*"lenis"/m.test(smooth), "Lenis is statically imported");

  // They must be reached through a dynamic import instead.
  assert.ok(arcIntro.includes('import("gsap")'), "GSAP is not dynamically imported");
  assert.ok(
    arcIntro.includes('import("gsap/ScrollTrigger")'),
    "ScrollTrigger is not dynamically imported",
  );
  assert.ok(smooth.includes('import("lenis")'), "Lenis is not dynamically imported");
});

test("count-up reserves its final width so numbers cannot shift layout", async () => {
  const css = await read("app/globals.css");
  const metric = await read("app/components/Metric.tsx");

  assert.match(metric, /countup-ghost/);
  assert.match(css, /\.countup-ghost\s*{[^}]*visibility:\s*hidden/);
  assert.match(css, /font-variant-numeric:\s*tabular-nums/);
});

test("uses the portrait asset, not the social card, for the hero", async () => {
  const portrait = await read("app/components/ParticlePortrait.tsx");
  assert.match(portrait, /hill-sudani-particle-profile-v1\.webp/);
  assert.ok(!portrait.includes("og.png"), "the hero is still using the social card");
});

/* ========================================================================== */
/* Load overture                                                              */
/* ========================================================================== */

test("renders the overture in the initial HTML", async () => {
  const html = await page();
  // Server-rendered, so there is no flash of hero-then-overlay on hydration.
  assert.match(html, /class="overture"/);
  assert.match(html, /overture-curve/);
  assert.match(html, /MNIST training loss/);
});

test("the overture curve traces the measured training run", async () => {
  const html = await page();

  const m =
    /overture-curve[^>]*?d="M([^"]+)"/.exec(html) ||
    /d="M([^"]{200,})"/.exec(html);
  assert.ok(m, "overture curve path not found in rendered HTML");

  const pts = m[1].split(" L").map((s) => s.split(" ").map(Number));
  assert.ok(pts.length > 50, "curve is too coarse to read as a curve");

  // Geometry mirrors LoadOverture.tsx exactly.
  const VW = 420, VH = 150, TOP = 0.62, BOTTOM = 0.06, PAD = 6;
  const yOf = (loss) => PAD + ((TOP - loss) / (TOP - BOTTOM)) * (VH - PAD);

  const source = await read("app/data/projects.ts");
  const block = /mnistTrainingLoss = \[([^\]]+)\]/.exec(source);
  assert.ok(block, "mnistTrainingLoss missing from the data layer");
  // Split before Number(): the array has a trailing comma, and Number("") is 0,
  // which would silently append a fake eleventh epoch at zero loss.
  const LOSS = block[1]
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map(Number);
  assert.ok(LOSS.every(Number.isFinite), "non-numeric entry in mnistTrainingLoss");
  assert.equal(LOSS.length, 10, "expected ten measured epochs");

  const lossAt = (u) => {
    const x = Math.min(1, Math.max(0, u)) * (LOSS.length - 1);
    const i = Math.min(LOSS.length - 2, Math.floor(x));
    return LOSS[i] + (LOSS[i + 1] - LOSS[i]) * (x - i);
  };

  // Every point must sit on the measured curve, not on an invented easing.
  let worst = 0;
  pts.forEach(([, y], i) => {
    worst = Math.max(worst, Math.abs(y - yOf(lossAt(i / (pts.length - 1)))));
  });
  assert.ok(worst < 0.05, `curve deviates from the measured run by ${worst}px`);

  // SVG y grows downward, so a correct loss curve DESCENDS across the frame.
  // Inverting this draws a rising line, which reads as the model getting worse.
  assert.ok(
    pts[pts.length - 1][1] > pts[0][1],
    "the loss curve is inverted — it rises instead of descending",
  );
  assert.ok(
    pts.every(([, y], i) => i === 0 || y >= pts[i - 1][1] - 0.01),
    "the loss curve is not monotonic",
  );
  assert.ok(
    Math.abs(pts[0][0]) < 0.01 && Math.abs(pts[pts.length - 1][0] - VW) < 0.01,
    "the curve does not span the plot width",
  );
});

test("the overture resolves to a real result, not a training detail", async () => {
  const source = await read("app/components/LoadOverture.tsx");
  const data = await read("app/data/projects.ts");

  // It ends on the accuracy that run produced, drawn from the artifact.
  assert.match(source, /mnistTestAccuracy/);
  assert.match(data, /mnistTestAccuracy = 97\.01/);
});

test("overture timings stay inside the duration tiers", async () => {
  const motion = await read("app/motion.ts");

  const grab = (name, block) =>
    Number(new RegExp(`${name}:\\s*([\\d.]+)`).exec(block)[1]);

  const full = /export const overture = \{([\s\S]*?)\} as const;/.exec(motion)[1];
  const reduced =
    /export const overtureReduced = \{([\s\S]*?)\} as const;/.exec(motion)[1];

  // No single beat may exceed the scene tier (dur.scene = 1.4s).
  for (const beat of ["draw", "lift", "hold"]) {
    assert.ok(
      grab(beat, full) <= 1.4,
      `overture.${beat} exceeds the --dur-5 ceiling`,
    );
  }

  // The overlay must never be able to outstay the hard ceiling.
  const total =
    grab("lead", full) + grab("draw", full) + grab("hold", full) + grab("lift", full);
  assert.ok(
    total <= grab("ceiling", full),
    `overture runs ${total}s but its ceiling is ${grab("ceiling", full)}s`,
  );

  // Reduced motion compresses the sequence rather than removing it.
  assert.ok(grab("draw", reduced) < grab("draw", full));
  assert.ok(grab("draw", reduced) > 0, "reduced motion must still play, not skip");
  assert.ok(grab("ceiling", reduced) < grab("ceiling", full));
});

test("the overture cannot trap the page behind it", async () => {
  const source = await read("app/components/LoadOverture.tsx");
  // A dropped frame or a backgrounded tab must not leave the overlay up.
  assert.match(source, /setTimeout/);
  assert.match(source, /ceiling/);
  assert.match(source, /setOverturePhase\("done"\)/);
});

test("hero and overture share one clock", async () => {
  const hero = await read("app/components/Hero.tsx");
  // The hero must not run its own session flag or its own load timers again.
  assert.ok(
    !hero.includes("sessionStorage"),
    "Hero owns overture state again — it must read the shared phase",
  );
  assert.match(hero, /useOverturePhase/);
});

test("server-renders the hero visible, never pre-hidden", async () => {
  const html = await page();

  // The overlay must be in the initial HTML...
  assert.match(html, /class="overture"/);

  // ...but the hero must NOT be, or a warm session is stranded: the server
  // bakes opacity:0 into the markup and, with no overture to reveal it,
  // nothing ever clears that inline style. The hero renders invisible.
  const heroBlock = html.slice(html.indexOf('class="hero-copy"'), html.indexOf('class="hero-visual"'));
  assert.ok(heroBlock.length > 200, "could not isolate the hero copy block");
  assert.ok(
    !/opacity:\s*0/.test(heroBlock),
    "hero is server-rendered with opacity 0 — warm sessions will show an empty hero",
  );

  // And the hero must take "done" as its server snapshot, which is what
  // guarantees the above.
  const hero = await read("app/components/Hero.tsx");
  assert.match(hero, /useOverturePhase\("done"\)/);
});

test("a settled hero carries no animation at all", async () => {
  const hero = await read("app/components/Hero.tsx");
  // Every Framer animation is rAF-driven. If the sequence is skipped or the
  // ceiling fires, animating the hero TO opacity 1 would leave it invisible
  // whenever rAF is throttled — a background tab at load is the ordinary case.
  assert.match(hero, /if \(settled\) return \{\};/);
});

test("the overture never flashes its plot on a warm reload", async () => {
  const html = await page();

  // The shell is server-rendered (no flash of hero-then-overlay), but its
  // CONTENTS must not be: the shell is --surface-void against a --surface-void
  // page and therefore invisible, while the curve and readout are not. Painting
  // them server-side showed a finished curve for a frame or two on every warm
  // reload, before the client could dismiss the overlay.
  assert.match(html, /class="overture"/);
  assert.match(
    html,
    /class="overture-plot" hidden=""/,
    "the overture plot is server-rendered visible — it will flash on reload",
  );

  // And the curve must be hidden from its very first paint, not by an effect.
  // pathLength normalizes the dash units so this needs no measured geometry.
  assert.match(html, /pathLength="1"/);
  assert.match(html, /stroke-dasharray:1;stroke-dashoffset:1/);
});

/* ========================================================================== */
/* Accessibility                                                              */
/* ========================================================================== */

test("keeps the accessibility foundations", async () => {
  const html = await page();

  assert.match(html, /class="skip-link"/);
  assert.match(html, /id="main-content"/);
  assert.match(html, /aria-labelledby="hero-title"/);
  assert.match(html, /aria-labelledby="contact-title"/);
  assert.match(html, /data-theme="dark"/);
  // Every count-up exposes its true value to assistive tech.
  assert.match(html, /class="sr-only"/);
});

/* ========================================================================== */
/* Discoverability                                                            */
/* ========================================================================== */

/**
 * A portfolio nobody can find is a portfolio that does not work. These three
 * artefacts all encode the site's origin, and they have to agree: a canonical
 * pointing one place while the sitemap advertises another is worse than having
 * neither, because it splits the site across two entries in an index.
 */
test("is discoverable, and agrees with itself about where it lives", async () => {
  const origin = "https://hill-sudani.vercel.app";

  const robots = await fetch(`http://127.0.0.1:${port}/robots.txt`);
  assert.equal(robots.status, 200, "robots.txt must be served");
  assert.equal(
    robots.headers.get("content-type")?.split(";")[0],
    "text/plain",
    "robots.txt must be plain text, not the 404 page",
  );
  const robotsBody = await robots.text();
  assert.match(robotsBody, /Allow: \//, "the site must not be disallowed");
  assert.match(robotsBody, new RegExp(`Sitemap: ${origin}/sitemap\.xml`));

  const sitemap = await fetch(`http://127.0.0.1:${port}/sitemap.xml`);
  assert.equal(sitemap.status, 200, "sitemap.xml must be served");
  const sitemapBody = await sitemap.text();
  assert.match(sitemapBody, new RegExp(`<loc>${origin}</loc>`));

  // The canonical is what stops preview deployments competing with production.
  const html = await page();
  assert.match(html, new RegExp(`<link rel="canonical" href="${origin}"/>`));

  // One module owns the origin, so these can never drift apart.
  const layout = await read("app/layout.tsx");
  const robotsSrc = await read("app/robots.ts");
  const sitemapSrc = await read("app/sitemap.ts");
  for (const [name, src] of [
    ["layout.tsx", layout],
    ["robots.ts", robotsSrc],
    ["sitemap.ts", sitemapSrc],
  ]) {
    assert.match(
      src,
      /from "\.\/site-url"/,
      `${name} must take the origin from site-url.ts, not hardcode its own`,
    );
    assert.doesNotMatch(
      src,
      /https:\/\/hill-sudani/,
      `${name} hardcodes the origin — it belongs in site-url.ts alone`,
    );
  }
});

/**
 * The social card is the first thing a recruiter sees when the link is pasted
 * into Slack or a DM. It has to be the right shape, and small enough that the
 * unfurling service actually fetches it rather than timing out.
 */
test("ships a social card that unfurlers will actually load", async () => {
  const response = await fetch(`http://127.0.0.1:${port}/og.png`);
  assert.equal(response.status, 200);

  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(bytes.subarray(1, 4).toString("latin1"), "PNG", "must be a PNG");

  // PNG stores dimensions in the IHDR chunk at a fixed offset.
  assert.equal(bytes.readUInt32BE(16), 1200, "og:image width must match the tag");
  assert.equal(bytes.readUInt32BE(20), 630, "og:image height must match the tag");

  assert.ok(
    bytes.length < 1_000_000,
    `og.png is ${(bytes.length / 1024).toFixed(0)}KB — too heavy for reliable unfurling`,
  );
});

/**
 * The design system promises dimmed text is "never illegible". That promise was
 * being made in comments while the values missed it: the arc intro's inactive
 * lines sat at 0.32 opacity and the thesis floor at 0.28, which composite over
 * --surface-void to 2.47:1 and 2.18:1 — both under WCAG's 3:1 minimum for large
 * text. This pins the floor to the alpha that actually satisfies the claim.
 */
test("dimmed text never drops below the legibility floor", async () => {
  const srgb = (c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  const luminance = ([r, g, b]) => 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b);
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const FG = [0xea, 0xe5, 0xdd]; // --text-primary
  const BG = [0x0e, 0x0c, 0x09]; // --surface-void
  const ratioAt = (alpha) =>
    contrast(FG.map((c, i) => Math.round(alpha * c + (1 - alpha) * BG[i])), BG);

  // Sanity-check the model against the value Lighthouse measured in the browser.
  assert.equal(ratioAt(0.32).toFixed(2), "2.47");

  const MIN = 3; // WCAG 1.4.3, large text
  assert.ok(ratioAt(0.4) >= MIN, "0.4 must clear the floor");
  assert.ok(ratioAt(0.36) < MIN, "the floor must be a real boundary, not slack");

  const css = await read("app/globals.css");
  const inactive = css.match(/\.arc-intro-line\s*\{[\s\S]*?opacity:\s*([\d.]+)/);
  assert.ok(inactive, "could not read the inactive arc-intro-line opacity");
  assert.ok(
    ratioAt(Number(inactive[1])) >= MIN,
    `inactive arc lines sit at ${inactive[1]} = ${ratioAt(Number(inactive[1])).toFixed(2)}:1`,
  );

  const thesis = await read("app/components/Thesis.tsx");
  const stops = thesis.match(/\[start, focus, end\],\s*\[([\d.]+),\s*1,\s*([\d.]+)\]/);
  assert.ok(stops, "could not read the thesis opacity keyframes");
  for (const stop of [stops[1], stops[2]]) {
    assert.ok(
      ratioAt(Number(stop)) >= MIN,
      `thesis rests at ${stop} = ${ratioAt(Number(stop)).toFixed(2)}:1`,
    );
  }
});

/**
 * An aria-label REPLACES the accessible name rather than adding to it, so a
 * label that omits the visible text leaves voice-control users with no way to
 * address the control (WCAG 2.5.3, Label in Name).
 */
test("the wordmark's accessible name contains its visible text", async () => {
  const header = await read("app/components/Header.tsx");
  const wordmark = header.match(/<a className="wordmark"[\s\S]*?<\/a>/);
  assert.ok(wordmark, "the wordmark must not carry an aria-label");
  assert.doesNotMatch(wordmark[0], /aria-label/);
  assert.match(wordmark[0], /HS/);
  assert.match(wordmark[0], /sr-only/, "the expansion must remain available to AT");
});

/* ========================================================================== */
/* Typography                                                                 */
/* ========================================================================== */

/**
 * The site shipped for weeks without its typeface. The stylesheet named the
 * family "Geist"; next/font registers it under a generated name reachable only
 * through --font-geist-sans. Nothing errored — every browser silently fell back
 * to Segoe UI, SF Pro or Arial. Only the rendered pixels showed it.
 */
test("the typeface is wired through next/font, not named literally", async () => {
  const layout = await read("app/layout.tsx");
  const css = (await read("app/globals.css")).replace(/\/\*[\s\S]*?\*\//g, "");
  const tokens = await read("app/tokens.css");

  assert.match(layout, /GeistSans\.variable/, "html must carry the Geist variable class");
  assert.match(layout, /GeistMono\.variable/);
  assert.match(tokens, /--font-sans:\s*var\(--font-geist-sans\)/);
  assert.match(tokens, /--font-mono:\s*var\(--font-geist-mono\)/);

  const literal = [...css.matchAll(/font-family:\s*([^;]+);/g)]
    .map((m) => m[1].trim())
    .filter((v) => !/^var\(--font-(sans|mono)\)$/.test(v));
  assert.deepEqual(literal, [], `font-family must go through tokens: ${literal}`);
  assert.doesNotMatch(css, /["']Geist( Mono)?["']/, "a literal Geist family name matches nothing");

  // The generated @font-face must actually be referenced by the page.
  const html = await page();
  assert.match(html, /class="[^"]*__variable/, "next/font variable class missing from <html>");
});

/* ========================================================================== */
/* Where to check it                                                          */
/* ========================================================================== */

test("every project links to its code, write-up and verify script", async () => {
  const html = await page();
  for (const slug of [
    "nn-from-scratch",
    "cuda-matmul",
    "induction-heads",
    "qlora-finetuning",
    "stat-arb-kalman",
  ]) {
    const repo = `https://github.com/Hill-Sudani/${slug}`;
    assert.ok(html.includes(`href="${repo}"`), `${slug}: no link to the code`);
    assert.ok(
      html.includes(`href="${repo}/blob/main/ARCHITECTURE.md"`),
      `${slug}: no link to the write-up`,
    );
    assert.ok(
      html.includes(`href="${repo}/blob/main/scripts/verify.py"`),
      `${slug}: no link to verify.py`,
    );
  }
});

/* ========================================================================== */
/* The resume agrees with the artifacts                                       */
/* ========================================================================== */

/**
 * The resume lived outside every check the site had, and drifted: it said 11%
 * where the artifact says 10.4%, credited a permutation test with rejecting a
 * strategy that passed it, compared four ablated heads against one control
 * head, and claimed model scales that were never run. Each of those is pinned
 * here so it cannot come back.
 */
test("the resume agrees with the artifacts", async () => {
  const { createHash } = await import("node:crypto");
  const tex = await read("resume/Hill_Sudani_Resume.tex");
  const body = tex.replace(/^\s*%.*$/gm, ""); // comments explain changes; claims live in the body

  // Numbers that must appear exactly as the artifacts give them.
  for (const value of [
    "202x", "248 ms", "50.2 s", "14.4", "6.04", "14.9", "32.0", // cuda-matmul
    "36,864", "0.03", "80", "5,766", "41x", "31-67",             // qlora
    "3.84", "99 on Google PageSpeed (desktop)",
  ]) {
    assert.ok(body.includes(value), `resume is missing the measured value ${value}`);
  }

  // Claims the artifacts contradict.
  for (const [pattern, why] of [
    [/11\%/, "deflated Sharpe is 10.4%, not 11%"],
    [/\b6x\b/i, "the slowdown is 6.04x"],
    [/0\.66-point/, "compares four induction heads with one control head; matched is 34.17 vs 33.08"],
    [/147x|36\.7 s/, "an earlier CUDA run; benchmark_results.csv gives 202x"],
    [/each with tests/i, "qlora-finetuning ships no test suite"],
    [/CrowdStrike|VITRA|SOC 2|CMMC/i, "ETS security work is described in general terms only"],
    [/test suite/i, "qlora-finetuning ships no test suite"],
    [/PageSpeed(?! \(desktop\))/, "99 was reproduced on desktop only"],
    [/permutation[^.]*correctly rejected/i, "the permutation test passed (p = 0.012)"],
  ]) {
    assert.doesNotMatch(body, pattern, why);
  }

  // A printed URL must be the URL the link goes to — people type these.
  for (const [, href, text] of body.matchAll(/\href\{https?:\/\/(?:www\.)?([^}]+?)\/?\}\{([^}]+)\}/g)) {
    if (href.startsWith("mailto")) continue;
    assert.equal(text, href.replace(/\/$/, ""), `printed "${text}" but links to ${href}`);
  }
  assert.match(body, /hill-sudani\.vercel\.app/, "the resume must point at the portfolio");

  // Roles on the site match roles on the resume.
  const site = await read("app/data/site.ts");
  for (const [title, from, to, when] of [
    ["Software Developer (Contract)", "Apr 2025", "Jun 2025", "April 2025 – June 2025"],
    ["Administrative Office Assistant", "May 2026", "Present", "May 2026 – Present"],
    ["MAT Mentor", "May 2026", "Present", "May 2026 – Present"],
  ]) {
    assert.ok(body.includes(title) && site.includes(title), `${title} missing on one side`);
    const line = body.split("\n").find((l) => l.includes(title));
    assert.ok(line.includes(`${from} -- ${to}`), `${title}: resume dates changed`);
    const role = site.slice(site.indexOf(`title: "${title}`));
    assert.equal(role.match(/when: "([^"]+)"/)[1], when, `${title}: site dates disagree with resume`);
  }

  // The PDF the site serves was built from THIS source, not an older one.
  const normalized = tex.replace(/\r\n/g, "\n");
  const hash = createHash("sha256").update(normalized).digest("hex");
  const built = (await read("resume/built-from.sha256")).trim();
  assert.equal(built, hash, "public/Hill-Sudani-Resume.pdf is stale — run `npm run resume`");
});

/**
 * The resume and the site once disagreed on three of five project dates. The
 * resume's dates are the confirmed ones; every project on both must match
 * (month compared by its first three letters: the resume abbreviates "Aug").
 */
test("project dates on the site match the resume", async () => {
  const tex = (await read("resume/Hill_Sudani_Resume.tex")).replace(/^\s*%.*$/gm, "");
  const data = await read("app/data/projects.ts");
  const norm = (d) => {
    const [month, year] = d.trim().split(/\s+/);
    return `${month.slice(0, 3)} ${year}`;
  };
  for (const [slug, heading] of [
    ["cuda-matmul", "CUDA-Accelerated Matrix Multiplication"],
    ["qlora-finetuning", "Parameter-Efficient Fine-Tuning"],
  ]) {
    const line = tex.split("\n").find((l) => l.includes(heading));
    assert.ok(line, `${heading} missing from resume`);
    const resumeDate = line.match(/\{([^{}]+)\}\s*$/)[1]; // last argument of \proj
    const at = data.indexOf(`slug: "${slug}"`);
    const siteDate = data.slice(at).match(/year: "([^"]+)"/)[1];
    assert.equal(norm(siteDate), norm(resumeDate), `${slug}: site ${siteDate} vs resume ${resumeDate}`);
  }
  const html = await page();
  assert.match(html, /CPT-eligible/, "work authorization must be stated");
});
