import packageJSON from "../../package.json" with { type: "json" };

/** Name, version and description shown at `GET /` and in the OpenAPI document. */
export const APP_METADATA = {
  NAME: "App API",
  VERSION: packageJSON.version,
  DESCRIPTION: packageJSON.description,
} as const;
