import React from "react";
import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { AppRoutes } from "./App";
import { buildStructuredDataJson, getSeoForPath, PUBLIC_PRERENDER_PATHS } from "./lib/seo";

export { PUBLIC_PRERENDER_PATHS };

export function renderRoute(url: string) {
  const html = renderToString(
    <React.StrictMode>
      <StaticRouter location={url}>
        <AppRoutes />
      </StaticRouter>
    </React.StrictMode>
  );

  const seo = getSeoForPath(url);
  const structuredDataJson = buildStructuredDataJson(url, seo);

  return {
    html,
    seo,
    structuredDataJson,
  };
}
