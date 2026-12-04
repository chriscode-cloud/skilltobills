import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "vite";

const rootDir = process.cwd();
const distDir = path.join(rootDir, "dist");
const ssrOutDir = path.join(rootDir, ".ssr-prerender");
const siteUrl = (process.env.VITE_SITE_URL || "https://skill2bills.vercel.app").replace(/\/+$/, "");

function escapeHtmlAttr(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeHtmlText(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function injectHeadMetadata(template, seo, structuredDataJson) {
  const canonicalUrl = `${siteUrl}${seo.canonicalPath === "/" ? "/" : seo.canonicalPath}`;
  const robotsContent = seo.noIndex ? "noindex, nofollow" : "index, follow";

  let output = template;

  output = output.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlText(seo.title)}</title>`);

  output = output.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${escapeHtmlAttr(seo.description)}" />`
  );

  output = output.replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="robots" content="${robotsContent}" />`
  );

  output = output.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`
  );

  output = output.replace(
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="${escapeHtmlAttr(seo.ogType)}" />`
  );

  output = output.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`
  );

  output = output.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${escapeHtmlAttr(seo.title)}" />`
  );

  output = output.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${escapeHtmlAttr(seo.description)}" />`
  );

  output = output.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${escapeHtmlAttr(seo.ogImage)}" />`
  );

  output = output.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${escapeHtmlAttr(seo.title)}" />`
  );

  output = output.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${escapeHtmlAttr(seo.description)}" />`
  );

  output = output.replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${escapeHtmlAttr(seo.ogImage)}" />`
  );

  output = output.replace(
    /<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
    `<script type="application/ld+json">\n      ${structuredDataJson}\n    </script>`
  );

  return output;
}

async function runPrerender() {
  const indexHtmlPath = path.join(distDir, "index.html");
  if (!fs.existsSync(indexHtmlPath)) {
    throw new Error("dist/index.html not found. Run `vite build` before prerendering.");
  }

  const baseTemplate = fs.readFileSync(indexHtmlPath, "utf8");

  await build({
    configFile: path.join(rootDir, "vite.config.ts"),
    logLevel: "silent",
    build: {
      ssr: path.join(rootDir, "src/entry-server.tsx"),
      outDir: ssrOutDir,
      emptyOutDir: true,
      rollupOptions: {
        output: {
          format: "es",
          entryFileNames: "entry-server.mjs",
        },
      },
    },
  });

  const serverEntryPath = path.join(ssrOutDir, "entry-server.mjs");
  const { renderRoute, PUBLIC_PRERENDER_PATHS } = await import(pathToFileURL(serverEntryPath).href);

  for (const routePath of PUBLIC_PRERENDER_PATHS) {
    const { html, seo, structuredDataJson } = renderRoute(routePath);

    // React 19 renderToString prepends <link rel="preload" .../> tags inside the subtree
    // when rendering only #root; hoist them cleanly into <head> instead of leaving them in #root.
    const hoistedPreloads = [];
    const cleanedHtml = html.replace(/<link\s+rel="preload"[^>]*\/?>/gi, (tag) => {
      const hrefMatch = tag.match(/href="([^"]+)"/i);
      const href = hrefMatch?.[1] || "";
      if (href && !baseTemplate.includes(`href="${href}"`) && !hoistedPreloads.some((t) => t.includes(`href="${href}"`))) {
        hoistedPreloads.push(tag.replace(/referrerPolicy=/gi, "referrerpolicy="));
      }
      return "";
    });

    let pageHtml = injectHeadMetadata(baseTemplate, seo, structuredDataJson);
    if (hoistedPreloads.length > 0) {
      pageHtml = pageHtml.replace("</head>", `    ${hoistedPreloads.join("\n    ")}\n  </head>`);
    }
    pageHtml = pageHtml.replace('<div id="root"></div>', `<div id="root">${cleanedHtml}</div>`);

    const targetFile =
      routePath === "/"
        ? path.join(distDir, "index.html")
        : path.join(distDir, routePath.replace(/^\/+/, ""), "index.html");

    fs.mkdirSync(path.dirname(targetFile), { recursive: true });
    fs.writeFileSync(targetFile, pageHtml, "utf8");
  }

  fs.rmSync(ssrOutDir, { recursive: true, force: true });
  console.log(`Prerendered ${PUBLIC_PRERENDER_PATHS.length} public routes into dist/.`);
}

runPrerender().catch((err) => {
  fs.rmSync(ssrOutDir, { recursive: true, force: true });
  console.error("Prerender failed:", err);
  process.exit(1);
});
