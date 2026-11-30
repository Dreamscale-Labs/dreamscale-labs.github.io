import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const html = existsSync("index.html") ? readFileSync("index.html", "utf8") : "";
const landingCssPath = "assets/landing/landing.css";
const blogCssPath = "blog/blog-index.css";
const articlePath = "blog/why/index.html";
const articleCssPath =
  "blog/why/article.css";
const css = existsSync(landingCssPath)
  ? readFileSync(landingCssPath, "utf8")
  : "";
const wordmarkPath = "assets/logo/dreamscale-labs.svg";
const wordmarkSvg = existsSync(wordmarkPath)
  ? readFileSync(wordmarkPath, "utf8")
  : "";
const blogIndex = existsSync("blog/index.html")
  ? readFileSync("blog/index.html", "utf8")
  : "";
const blogCss = existsSync(blogCssPath)
  ? readFileSync(blogCssPath, "utf8")
  : "";
const articleHtml = existsSync(articlePath)
  ? readFileSync(articlePath, "utf8")
  : "";
const articleCss = existsSync(articleCssPath)
  ? readFileSync(articleCssPath, "utf8")
  : "";

function readPngMetadata(path) {
  const png = readFileSync(path);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.deepEqual(png.subarray(0, 8), signature, `${path} must be a PNG`);
  return {
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
    colorType: png[25],
  };
}

function readIcoSizes(path) {
  const ico = readFileSync(path);
  assert.equal(ico.readUInt16LE(0), 0, `${path} has an invalid reserved field`);
  assert.equal(ico.readUInt16LE(2), 1, `${path} must contain icons`);
  const count = ico.readUInt16LE(4);
  return Array.from({ length: count }, (_, index) => {
    const offset = 6 + index * 16;
    return {
      width: ico[offset] || 256,
      height: ico[offset + 1] || 256,
    };
  });
}

test("favicon raster assets cover modern platform sizes", () => {
  const pngSizes = new Map([
    ["favicon-16x16.png", 16],
    ["favicon-32x32.png", 32],
    ["apple-touch-icon.png", 180],
    ["android-chrome-192x192.png", 192],
    ["android-chrome-512x512.png", 512],
    ["android-chrome-maskable-512x512.png", 512],
  ]);

  for (const [path, size] of pngSizes) {
    assert.ok(existsSync(path), `${path} must exist`);
    assert.deepEqual(readPngMetadata(path), {
      width: size,
      height: size,
      colorType: path.includes("maskable") ? 2 : 6,
    });
  }

  assert.ok(existsSync("favicon.ico"), "favicon.ico must exist");
  assert.deepEqual(readIcoSizes("favicon.ico").sort((a, b) => a.width - b.width), [
    { width: 16, height: 16 },
    { width: 32, height: 32 },
    { width: 48, height: 48 },
  ]);
});

test("every public page declares the complete favicon metadata set", () => {
  const pages = new Map([
    ["index.html", html],
    ["blog/index.html", blogIndex],
    [articlePath, articleHtml],
    ["praxis/index.html", readFileSync("praxis/index.html", "utf8")],
    ["isaac/index.html", readFileSync("isaac/index.html", "utf8")],
    ["bagel/index.html", readFileSync("bagel/index.html", "utf8")],
  ]);
  const requiredTags = [
    '<link rel="icon" href="/favicon.ico" sizes="any">',
    '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
    '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
    '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
    '<link rel="icon" type="image/svg+xml" href="/favicon.svg">',
    '<link rel="manifest" href="/site.webmanifest">',
    '<meta name="theme-color" content="#ffffff">',
  ];

  for (const [path, source] of pages) {
    for (const tag of requiredTags) {
      assert.ok(source.includes(tag), `${path} must contain ${tag}`);
    }
  }

  assert.ok(existsSync("site.webmanifest"), "site.webmanifest must exist");
  const manifest = JSON.parse(readFileSync("site.webmanifest", "utf8"));
  assert.deepEqual(manifest, {
    name: "Dreamscale Labs",
    short_name: "DSL",
    icons: [
      {
        src: "/android-chrome-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/android-chrome-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/android-chrome-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    theme_color: "#ffffff",
    background_color: "#ffffff",
    display: "browser",
    start_url: "/",
    scope: "/",
  });

  for (const icon of manifest.icons) {
    assert.ok(existsSync(icon.src.slice(1)), `${icon.src} must resolve`);
  }
});

test("every public page loads PostHog through the proxy with the app's shared cookie", () => {
  const pages = [
    "index.html",
    "blog/index.html",
    articlePath,
    "blog/hud/index.html",
    "blog/transport-v2/index.html",
    "blog/excavate/index.html",
    "terms/index.html",
    "privacy/index.html",
    "praxis/index.html",
    "isaac/index.html",
    "bagel/index.html",
  ];
  for (const path of pages) {
    assert.match(
      readFileSync(path, "utf8"),
      /<script defer src="\/assets\/analytics\/posthog\.js\?v=\d+"><\/script>\s*<\/head>/,
      `${path} must load PostHog in its head`,
    );
  }

  const posthog = readFileSync("assets/analytics/posthog.js", "utf8");
  assert.match(posthog, /api_host: "https:\/\/v\.dreamscalelabs\.com"/);
  assert.match(posthog, /cross_subdomain_cookie: true/);
  assert.match(posthog, /person_profiles: "identified_only"/);
  assert.match(posthog, /"marketing_link_clicked"/);
  assert.ok(html.includes("GTM-TSVFWT88"), "the homepage keeps Google Analytics");
});

test("every public page has a large-image link preview", () => {
  const pages = [
    "index.html",
    "blog/index.html",
    articlePath,
    "blog/hud/index.html",
    "blog/transport-v2/index.html",
    "blog/excavate/index.html",
  ];
  const requiredTags = [
    '<meta property="og:image" content="https://www.dreamscalelabs.com/assets/social/og-image.png">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:site" content="@dreamscalelabs">',
  ];
  for (const path of pages) {
    const source = readFileSync(path, "utf8");
    for (const tag of requiredTags) {
      assert.ok(source.includes(tag), `${path} must contain ${tag}`);
    }
    for (const property of ["og:title", "og:description", "og:url"]) {
      assert.ok(source.includes(`<meta property="${property}" content="`), `${path} must set ${property}`);
    }
  }

  assert.deepEqual(readPngMetadata("assets/social/og-image.png"), {
    width: 1200,
    height: 630,
    colorType: 2,
  });
});

test("/isaac has its own link preview, its price, sign-up links and local assets that exist", () => {
  const isaac = readFileSync("isaac/index.html", "utf8");
  for (const tag of [
    '<meta property="og:image" content="https://www.dreamscalelabs.com/assets/social/isaac-og.png">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:url" content="https://dreamscalelabs.com/isaac/">',
    '<link rel="canonical" href="https://dreamscalelabs.com/isaac/">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:site" content="@dreamscalelabs">',
  ]) {
    assert.ok(isaac.includes(tag), `isaac/index.html must contain ${tag}`);
  }
  assert.deepEqual(readPngMetadata("assets/social/isaac-og.png"), { width: 1200, height: 630, colorType: 2 });
  assert.match(isaac, /<strong>\$5<\/strong><span>per robot-hour<\/span>/);
  // Its sign-up buttons are tagged for the Isaac 0.5 launch campaign.
  assert.equal((isaac.match(/href="https:\/\/app\.dreamscalelabs\.com\/signin\?callbackURL=\/dashboard&amp;utm_source=dreamscalelabs&amp;utm_medium=isaac-page&amp;utm_campaign=isaac-0\.5-launch"/g) || []).length, 2);
  // The launch copy rules: no speed claims, nothing that reads as a partnership.
  assert.doesNotMatch(isaac, /\b(fast|faster|fastest|real[- ]time|unlimited|free forever)\b|×|with Perceptron/i);
  for (const model of ["isaac-0.5-yam", "isaac-0.5-so101", "isaac-0.5-libero"]) {
    assert.ok(isaac.includes(model), `isaac/index.html must name ${model}`);
  }
  for (const [, ref] of isaac.matchAll(/(?:src|href|poster)="(\/[^"?#]*)(?:[?#][^"]*)?"/g)) {
    const target = ref.endsWith("/") ? `${ref.slice(1)}index.html` : ref.slice(1);
    assert.ok(existsSync(target), `isaac/index.html: missing ${ref}`);
  }
});

test("/bagel has its own link preview, its prices, sign-up links and local assets that exist", () => {
  const bagel = readFileSync("bagel/index.html", "utf8");
  for (const tag of [
    '<meta property="og:image" content="https://www.dreamscalelabs.com/assets/social/bagel-og.png">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:url" content="https://dreamscalelabs.com/bagel/">',
    '<link rel="canonical" href="https://dreamscalelabs.com/bagel/">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:site" content="@dreamscalelabs">',
  ]) {
    assert.ok(bagel.includes(tag), `bagel/index.html must contain ${tag}`);
  }
  assert.match(bagel, /<meta property="og:image:alt" content="[^"]+">/);
  assert.deepEqual(readPngMetadata("assets/social/bagel-og.png"), { width: 1200, height: 630, colorType: 2 });
  assert.match(bagel, /<strong>\$5<\/strong><span>per robot-hour<\/span>/);
  assert.match(bagel, /<strong>\$6\.84<\/strong><span>per GPU-hour<\/span>/);
  // The data-sharing rate is undecided: it lives only inside its marked block, so dropping the block drops it.
  const outsideShareTier = bagel.replace(/<!-- DATA-SHARING TIER: pending launch decision -->[\s\S]*?<!-- \/DATA-SHARING TIER: pending launch decision -->/g, "");
  assert.doesNotMatch(outsideShareTier, /\$3\.50|share your BR1 inference data/i);
  // Its sign-up buttons open BR1 fine-tuning, tagged for the launch campaign.
  assert.equal((bagel.match(/href="https:\/\/app\.dreamscalelabs\.com\/signin\?callbackURL=\/dashboard\/training\/new%3Fbase%3Dbagel-robotics-1-base&amp;utm_source=dreamscalelabs&amp;utm_medium=bagel-page&amp;utm_campaign=bagel-robotics-1-launch"/g) || []).length, 2);
  // The launch copy rules: no speed claims, no deal terms, nothing confidential.
  assert.doesNotMatch(bagel, /\b(fast|faster|fastest|real[- ]time|unlimited|free forever|latency|ms)\b|\d\s*(?:%|percent)|revenue share|rev share/i);
  // The agreement covers Bagel Labs' name and logo only: no Bagel footage or photos.
  assert.doesNotMatch(bagel, /<video|\.(?:mp4|webm|jpe?g|webp|gif)\b/i);
  for (const [, ref] of bagel.matchAll(/(?:src|href|poster)="(\/[^"?#]*)(?:[?#][^"]*)?"/g)) {
    const target = ref.endsWith("/") ? `${ref.slice(1)}index.html` : ref.slice(1);
    assert.ok(existsSync(target), `bagel/index.html: missing ${ref}`);
  }
  for (const svg of readdirSync("assets/bagel").filter((name) => name.endsWith(".svg"))) {
    assert.doesNotMatch(readFileSync(join("assets/bagel", svg), "utf8"), /<script|\son[a-z]+=|javascript:|href=/i, `assets/bagel/${svg} must be a plain SVG`);
  }
});

test("/praxis has its own link preview, its price, sign-up links and local assets that exist", () => {
  const praxis = readFileSync("praxis/index.html", "utf8");
  for (const tag of [
    '<meta property="og:image" content="https://www.dreamscalelabs.com/assets/social/praxis-og.png">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:url" content="https://dreamscalelabs.com/praxis/">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:site" content="@dreamscalelabs">',
  ]) {
    assert.ok(praxis.includes(tag), `praxis/index.html must contain ${tag}`);
  }
  assert.deepEqual(readPngMetadata("assets/social/praxis-og.png"), { width: 1200, height: 630, colorType: 2 });
  // The free week is over: the closing facts give the price.
  assert.match(praxis, /<strong>\$5<\/strong><span>per robot-hour<\/span>/);
  assert.doesNotMatch(praxis, /free for 7 days|run (it|praxis-1) free/i);
  // Its sign-up buttons land signed-up visitors on the dashboard, tagged for the launch campaign.
  assert.equal((praxis.match(/href="https:\/\/app\.dreamscalelabs\.com\/signin\?callbackURL=\/dashboard&amp;utm_source=dreamscalelabs&amp;utm_medium=praxis-page&amp;utm_campaign=praxis-1-launch"/g) || []).length, 2);
  // The launch copy rules: no speed claims, nothing that reads as a partnership.
  assert.doesNotMatch(praxis, /\b(fast|faster|fastest|real[- ]time|unlimited|free forever)\b|×|with Runway/i);
  assert.match(praxis, /praxis-1-yam/);
  assert.match(praxis, /praxis-1-droid/);
  for (const [, ref] of praxis.matchAll(/(?:src|href|poster)="(\/[^"?#]*)(?:[?#][^"]*)?"/g)) {
    const target = ref.endsWith("/") ? `${ref.slice(1)}index.html` : ref.slice(1);
    assert.ok(existsSync(target), `praxis/index.html: missing ${ref}`);
  }
  // The homepage's announce bar announces Bagel-Robotics-1 and links its page (no promo price), and no free-week offer remains.
  assert.match(html, /<a class="announce-link announce-headline" href="\/bagel\/">Bagel-Robotics-1 from Bagel Labs is now live for fine-tuning /);
  assert.doesNotMatch(html, /Free through/);
});

test("blog headers use the shared Dreamscale wordmark", () => {
  const pages = new Map([
    ["blog/index.html", blogIndex],
    [articlePath, articleHtml],
  ]);

  for (const [path, source] of pages) {
    assert.match(source, /src="\/assets\/landing\/brand\.svg"/);
    assert.match(source, /width="188"/);
    assert.doesNotMatch(source, /src="\/assets\/logo\/dsl-mark\.png"/);
  }

  for (const [path, source] of [
    [landingCssPath, css],
    [blogCssPath, blogCss],
    [articleCssPath, articleCss],
  ]) {
    assert.doesNotMatch(
      source,
      /\.site-logo img\s*{[^}]*\btransform(?:-origin)?:/s,
      `${path} must not distort the header favicon`
    );
  }
});

test("blog index matches the Dreamscale identity and lists the canonical essay", () => {
  assert.match(blogIndex, /<h1 class="index-title">Blog<\/h1>/);
  assert.match(blogIndex, /<title>Blog — Dreamscale Labs<\/title>/);
  assert.match(blogIndex, /aria-label="Blog posts"/);
  assert.doesNotMatch(blogIndex, /<article class="article"/);
  assert.match(
    blogIndex,
    /href="\/blog\/why\/"/
  );
  assert.match(blogIndex, /<time datetime="2026-07-24">July 24, 2026<\/time>/);
  assert.match(blogIndex, /Why Robot Brains Will Live in the Cloud/);
  assert.match(blogIndex, /The case for off-board robotics inference/);
  assert.match(blogIndex, /src="\/assets\/landing\/brand\.svg"/);
});

test("blog index uses Unbounded heading, Mluvka post titles, and Crimson Text descriptions", () => {
  assert.match(blogCss, /@font-face\s*{[^}]*font-family:\s*"Mluvka"/s);
  assert.match(blogCss, /Mluvka-Regular-web\.woff2/);
  assert.match(
    blogIndex,
    /fonts\.googleapis\.com\/css2\?family=Crimson\+Text:wght@400;600&amp;display=swap/
  );
  assert.match(blogCss, /--title-font:\s*"Mluvka"/);
  assert.match(blogCss, /--text-font:\s*"Crimson Text"/);
  assert.match(
    blogCss,
    /\.index-title\s*{[^}]*font-family:\s*"Unbounded",\s*var\(--title-font\)/s
  );
  assert.match(
    blogCss,
    /\.post-title\s*{[^}]*font-family:\s*var\(--title-font\)/s
  );
  assert.match(
    blogCss,
    /\.post-description\s*{[^}]*font-family:\s*var\(--text-font\)/s
  );
  assert.match(
    blogCss,
    /\.post-description\s*{[^}]*font-size:\s*clamp\(1\.2rem,\s*2\.8vw,\s*1\.45rem\)/s
  );
  assert.match(blogCss, /body\s*{[^}]*zoom:\s*0\.75/s);
  assert.match(blogCss, /@media \(max-width:\s*510px\)/);
  assert.match(blogCss, /:focus-visible/);
});

test("canonical article route preserves the complete research essay and latest additions", () => {
  assert.ok(existsSync(articlePath));
  assert.ok(existsSync(articleCssPath));
  assert.ok(existsSync("assets/blog/cloud-inference-architecture.png"));
  assert.match(articleHtml, /<article class="article"/);
  assert.match(articleHtml, /<h1>Why Robot Brains Will Live in the Cloud<\/h1>/);
  assert.match(articleHtml, /The case for off-board robotics inference/);
  assert.doesNotMatch(articleHtml, /Essay 001|18 min read/);
  assert.doesNotMatch(articleHtml, /<div class="article-meta">/);
  assert.match(articleHtml, /Scaling Laws are Here to Stay/);
  assert.match(articleHtml, /The State of On-board Compute/);
  assert.match(
    articleHtml,
    /Impacts on Robot Cost, Hardware, Access, and Beyond/
  );
  assert.match(articleHtml, /Critiques on Off-board Inference/);
  assert.match(articleHtml, /cloud-inference-architecture\.png/);
  assert.match(articleHtml, /<table>/);
  assert.match(articleHtml, /<figcaption>/);
  assert.equal([...articleHtml.matchAll(/<figcaption>/g)].length, 2);
  assert.match(articleHtml, /class="end-note"/);
  assert.match(articleHtml, /mailto:contact@dreamscalelabs\.com/);
  assert.match(articleHtml, /src="\/assets\/landing\/brand\.svg"/);
  assert.match(
    articleHtml,
    /href="\/blog\/why\/article\.css"/
  );
  assert.equal([...articleHtml.matchAll(/<p(?:\s|>)/g)].length, 61);
  assert.equal([...articleHtml.matchAll(/<h2(?:\s|>)/g)].length, 6);
  assert.equal([...articleHtml.matchAll(/<h3>/g)].length, 6);
});

test("article titles use Mluvka and reading text uses Crimson Text at the shared scale", () => {
  assert.match(
    articleHtml,
    /fonts\.googleapis\.com\/css2\?family=Crimson\+Text:wght@400;600&amp;display=swap/
  );
  assert.match(articleCss, /@font-face\s*{[^}]*font-family:\s*"Mluvka"/s);
  assert.match(articleCss, /--title-font:\s*"Mluvka"/);
  assert.match(articleCss, /--text-font:\s*"Crimson Text"/);
  assert.match(
    articleCss,
    /\.article-title-block h1\s*{[^}]*font-family:\s*var\(--title-font\)/s
  );
  assert.match(
    articleCss,
    /\.article\s*{[^}]*font-family:\s*var\(--text-font\)/s
  );
  assert.match(
    articleCss,
    /\.article\s*{[^}]*font-size:\s*clamp\(1\.25rem,\s*2\.266667vw,\s*1\.4rem\)/s
  );
  assert.match(articleCss, /\.table-wrap\s*{[^}]*overflow-x:\s*auto/s);
  assert.match(articleCss, /body\s*{[^}]*zoom:\s*0\.75/s);
  assert.match(articleCss, /@media \(max-width:\s*510px\)/);
  assert.match(articleCss, /\.end-note\s*{/);
  assert.match(articleCss, /figcaption\s*{/);
  assert.match(articleCss, /:focus-visible/);
});

test("blog routes use root-relative local references that exist", () => {
  const pages = new Map([
    ["blog/index.html", blogIndex],
    [articlePath, articleHtml],
  ]);

  for (const [pagePath, pageHtml] of pages) {
    const refs = [...pageHtml.matchAll(/(?:href|src)="([^"]+)"/g)]
      .map((match) => match[1].split(/[?#]/)[0])
      .filter((ref) => ref && !/^(?:https?:|mailto:|#)/.test(ref));

    for (const ref of refs) {
      assert.match(ref, /^\//, `${pagePath} must use a root-relative reference`);
      const targetPath = ref.endsWith("/")
        ? `${ref.slice(1)}index.html`
        : ref.slice(1);
      assert.ok(
        existsSync(targetPath),
        `${pagePath} resolves ${ref} to missing ${targetPath}`
      );
    }
  }

  for (const [cssPath, cssSource] of [
    [blogCssPath, blogCss],
    [articleCssPath, articleCss],
  ]) {
    const fontRef = cssSource.match(
      /url\("([^"]+Mluvka-Regular-web\.woff2)"\)/
    )?.[1];
    assert.equal(fontRef, "/assets/fonts/Mluvka-Regular-web.woff2");
    assert.ok(existsSync(fontRef.slice(1)), `${cssPath} resolves ${fontRef}`);
  }
});

test("landing serves the selected design with working local assets and demo links", () => {
  assert.doesNotMatch(html, /noindex|prototypes\/|All concepts/);
  assert.match(html, /id="training"/);
  assert.match(html, /id="inference-canvas"/);
  assert.match(html, /id="models"/);
  assert.match(html, /id="blog"/);
  // Pricing sits between Models and Blog, is linked from both navs and the footer,
  // and states the two public rates.
  assert.ok(html.indexOf('id="models"') < html.indexOf('id="pricing"'));
  assert.ok(html.indexOf('id="pricing"') < html.indexOf('id="blog"'));
  assert.equal((html.match(/href="#pricing"/g) || []).length, 3);
  assert.match(html, /\$5<\/span> <span class="price-unit">per robot-hour/);
  assert.match(html, /\$6\.84<\/span> <span class="price-unit">per GPU-hour/);
  assert.match(html, /class="hero-partners"/);
  assert.match(html, /id="cloud-canvas"/);
  assert.match(html, /The real-time cloud for physical AI/);
  assert.match(html, /https:\/\/cal.com\/team\/dreamscale-labs\/demo/);
  assert.doesNotMatch(html, /youtube\.com\/embed/);
  assert.ok(html.indexOf('id="training"') < html.indexOf('id="inference"'));
  assert.equal((html.match(/class="model-card"/g) || []).length, 4);
  for (const [, ref] of html.matchAll(/(?:src|href|poster)="(\/[^"?#]*)(?:[?#][^"]*)?"/g)) {
    const target = ref.endsWith('/') ? ref.slice(1) + 'index.html' : ref.slice(1);
    assert.ok(existsSync(target), `Missing asset: ${ref}`);
  }
  assert.match(css, /prefers-reduced-motion/);
});

// The product was renamed to Dreamscale. Every file GitHub Pages serves is public,
// including prototypes and unreferenced assets, so the legacy name must not appear
// in any served path or text file.
const legacyName = /drop[\s_-]?bear/i;

function servedFiles(dir = ".") {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith(".") || entry.name === "node_modules") return [];
    const path = join(dir, entry.name);
    return entry.isDirectory() ? servedFiles(path) : [path];
  });
}

test("no served path or text file uses the legacy product name", () => {
  const textFile = /\.(?:html|css|js|mjs|md|svg|json|webmanifest|txt|xml)$|^CNAME$/;
  for (const path of servedFiles()) {
    assert.doesNotMatch(path, legacyName, `${path} is served under a legacy name`);
    if (path === join("tests", "static-page.test.mjs")) continue;
    if (!textFile.test(path)) continue;
    assert.doesNotMatch(readFileSync(path, "utf8"), legacyName, `${path} mentions the legacy name`);
  }
});

test("legal pages exist and are linked from the homepage footer navigation", () => {
  for (const [path, title] of [
    ["terms/index.html", "Terms of Use"],
    ["privacy/index.html", "Privacy Policy"],
  ]) {
    const page = readFileSync(path, "utf8");
    assert.ok(page.includes(`<h1>${title}</h1>`), `${path} must be titled ${title}`);
    assert.ok(!/\[publish date|____|DRAFT|▸/.test(page), `${path} must not carry draft markers`);
    assert.ok(page.includes('<meta name="robots" content="noindex">'), `${path} must stay out of search results`);
    const footer = page.match(/<footer[\s\S]*?<\/footer>/)[0];
    assert.ok(!/\/terms\/|\/privacy\//.test(footer), `${path} must not link the legal pages from its footer`);
  }

  const footerLinks = html.match(/<nav class="footer-links"[\s\S]*?<\/nav>/)[0];
  assert.match(footerLinks, /<span>EXPLORE<\/span>[\s\S]*?<span>LEGAL<\/span><a href="\/terms\/">Terms ↗<\/a><a href="\/privacy\/">Privacy ↗<\/a>/);
  const footerBottom = html.match(/<div class="footer-bottom">[\s\S]*?<\/footer>/)[0];
  assert.match(footerBottom, /<span>© 2026 Dreamscale Labs<\/span><div class="footer-socials">/);
  assert.doesNotMatch(footerBottom, /href="\/(terms|privacy)\/"/);
  for (const path of ["blog/index.html", articlePath, "blog/hud/index.html", "blog/transport-v2/index.html", "blog/excavate/index.html"]) {
    assert.ok(!/href="\/(terms|privacy)\/"/.test(readFileSync(path, "utf8")), `${path} must not link to the legal pages`);
  }
});

test("robots.txt opens the site and never blocks a page that relies on noindex", () => {
  const rules = readFileSync("robots.txt", "utf8")
    .split("\n")
    .filter((line) => line && !line.startsWith("#"));
  assert.deepEqual(rules, ["User-agent: *", "Allow: /", "Disallow: /docs/"]);
  for (const path of ["terms/index.html", "privacy/index.html", "prototypes/index.html"]) {
    assert.ok(readFileSync(path, "utf8").includes("noindex"), `${path} must carry the noindex robots.txt leaves readable`);
  }
});
