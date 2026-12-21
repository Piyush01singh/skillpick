// Verify a signature bundle with sigstore-js, the way a client without Cosign
// does. Usage: node verify-bundle.mjs <sigstore-install-dir> <bundle> <file> <identity>
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const [modules, bundle, file, identity] = process.argv.slice(2);
if (!identity) throw Error("Usage: <dir> <bundle> <file> <identity>");
const { verify } = createRequire(resolve(modules, "package.json"))("sigstore");
const parsed = JSON.parse(readFileSync(bundle, "utf8"));
if (!/^application\/vnd\.dev\.sigstore\.bundle/.test(parsed.mediaType ?? ""))
  throw Error(bundle + " is not a Sigstore bundle. Legacy Cosign format?");
await verify(parsed, readFileSync(file), {
  certificateIdentityURI: identity,
  certificateIssuer: "https://token.actions.githubusercontent.com",
});
console.log("sigstore-js verified " + bundle);
