// @sd/privacy: the "your ghost's name never leaves your phone" building blocks (§15.4): the LocalOnly brand,
// the local-name registry and payload scanner used by the network chokepoint, AI redaction/restore, fragment-only
// link builders and image metadata checks. Pure: no React, Next, Supabase or node:* imports.
export * from "./local-only";
export * from "./registry";
export * from "./scanner";
export * from "./chokepoint";
export * from "./redact";
export * from "./fragment";
export * from "./exif";
export * from "./fixtures/index";
