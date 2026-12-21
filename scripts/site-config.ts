// The one place the public website's identity is defined. Everything else is
// generated from it or checked against it by test/site.test.ts.
export const ORIGIN = "https://skillpick-site.vercel.app";
export const REPOSITORY = "https://github.com/Piyush01singh/skillpick";
export const PACKAGE = "@piyush01singh/skillpick";

// The version npm `latest` serves today. Raise it only after publication, then
// run `pnpm site:build`: pages stop labelling newer commands as unreleased.
export const PUBLISHED_VERSION = "1.0.0-preview.4";
export const STABLE_PUBLISHED = !PUBLISHED_VERSION.includes("-");

// Licenses whose metadata the site may redistribute with attribution.
export const REDISTRIBUTABLE = ["MIT", "Apache-2.0", "CC-BY-4.0"];
