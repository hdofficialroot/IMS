import type { AppOpenApi } from "@/types";

import { Scalar } from "@scalar/hono-api-reference";

import { OPENAPI_CONFIG } from "@/config/open-api";

/** Serves the Scalar API reference UI at `/docs`. */
export function registerScalarUI(app: AppOpenApi) {
  app.get(
    OPENAPI_CONFIG.docsPath,
    Scalar({
      url: OPENAPI_CONFIG.specPath,
      layout: "classic",
      theme: "saturn",
      defaultHttpClient: { targetKey: "js", clientKey: "fetch" },
    }),
  );
}
