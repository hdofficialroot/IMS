import { pinoLogger } from "hono-pino";
import pino from "pino";

import { isDevelopment } from "@/config/constants";
import { env } from "@/config/env";

/**
 * Structured request logging. Every handler gets `c.get("logger")`, already tagged with
 * the request id, so a log line can be traced back to one request in the dashboard.
 */
export function loggerMiddleware() {
  const loggerInstance = pino({
    level: env.LOG_LEVEL,
    ...(isDevelopment && {
      transport: {
        target: "pino/file",
        options: { destination: 1 },
      },
    }),
  });

  return pinoLogger({ pino: loggerInstance });
}
