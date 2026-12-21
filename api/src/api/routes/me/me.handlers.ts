import type { GetMeRoute } from "./me.routes";

import type { AppRouteHandler } from "@/types";

import * as HttpStatusCodes from "stoker/http-status-codes";

export const getMeHandler: AppRouteHandler<GetMeRoute> = (c) => {
  // Non-null because `requireAuth()` is in this route's middleware — it has already
  // returned 401 for every case where `currentUser` would be absent.
  const currentUser = c.get("currentUser")!;

  return c.json(currentUser, HttpStatusCodes.OK);
};
