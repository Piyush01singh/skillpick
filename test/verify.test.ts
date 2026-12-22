import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { verifyReleaseSignature } from "../packages/cli/src/verify";
import trustedRoot from "../packages/cli/src/sigstore-trusted-root.json";

// The manifest and signature published by the v1.0.0-preview.4 tag workflow.
// Real production signatures over public data, not test credentials.
const dir = "test/fixtures/signed-preview4/";
const manifest = gunzipSync(readFileSync(dir + "manifest.json.gz"));
const signature = readFileSync(dir + "manifest.sig");
const signed = "1.0.0-preview.4";
const verify = (
  data = manifest,
  sig = signature,
  version = signed,
  root?: unknown,
) => verifyReleaseSignature(data, sig, version, root);
const edit = (change: (x: any) => void) => {
  const x = JSON.parse(signature.toString());
  change(x);
  return Buffer.from(JSON.stringify(x));
};
const flip = (value: string) => {
  const b = Buffer.from(value, "base64");
  b[b.length - 1] ^= 1;
  return b.toString("base64");
};

describe("release signature verification without cosign", () => {
  it("accepts the published signature for its own tag", () => {
    expect(() => verify()).not.toThrow();
  });
  it("rejects an altered manifest", () => {
    const altered = Buffer.from(manifest);
    altered[altered.length - 2] ^= 1;
    expect(() => verify(altered)).toThrow(/verification failed/);
  });
  it.each(["1.0.0", "1.0.0-preview.3", "1.0.0-preview.40", "1.0.0-preview"])(
    "rejects the identity of another version (%s)",
    (version) => {
      expect(() => verify(manifest, signature, version)).toThrow(
        /verification failed/,
      );
    },
  );
  it.each([
    ["truncated file", signature.subarray(0, 4000)],
    ["empty file", Buffer.alloc(0)],
    [
      "altered signature",
      edit((x) => (x.base64Signature = flip(x.base64Signature))),
    ],
    ["missing certificate", edit((x) => delete x.cert)],
    ["missing log entry", edit((x) => delete x.rekorBundle)],
    [
      "altered log promise",
      edit(
        (x) =>
          (x.rekorBundle.SignedEntryTimestamp = flip(
            x.rekorBundle.SignedEntryTimestamp,
          )),
      ),
    ],
    [
      "altered log time",
      edit((x) => (x.rekorBundle.Payload.integratedTime += 1)),
    ],
  ])("rejects a signature with %s", (_name, bad) => {
    expect(() => verify(manifest, bad)).toThrow(/verification failed/);
  });
  it.each(["certificateAuthorities", "tlogs", "ctlogs"])(
    "rejects when the pinned root lacks %s",
    (key) => {
      expect(() =>
        verify(manifest, signature, signed, { ...trustedRoot, [key]: [] }),
      ).toThrow(/verification failed/);
    },
  );
});

// The same published signature in the Sigstore bundle layout that
// `cosign sign-blob --new-bundle-format` and cosign 3 write, assembled with the
// inclusion proof Rekor serves for that log entry.
describe("Sigstore bundle layout", () => {
  const bundle = readFileSync(dir + "manifest.sigstore.json");
  const change = (edit: (x: any) => void) => {
    const x = JSON.parse(bundle.toString());
    edit(x);
    return Buffer.from(JSON.stringify(x));
  };
  it("accepts the exact identity and rejects another tag", () => {
    expect(() => verify(manifest, bundle)).not.toThrow();
    expect(() => verify(manifest, bundle, "1.0.0")).toThrow(/failed/);
  });
  it.each([
    [
      "altered inclusion proof",
      change((x) => {
        const p = x.verificationMaterial.tlogEntries[0].inclusionProof;
        p.hashes[0] = flip(p.hashes[0]);
      }),
    ],
    [
      "no transparency log entry",
      change((x) => (x.verificationMaterial.tlogEntries = [])),
    ],
    [
      "altered signature",
      change(
        (x) =>
          (x.messageSignature.signature = flip(x.messageSignature.signature)),
      ),
    ],
  ])("rejects %s", (_name, bad) => {
    expect(() => verify(manifest, bad)).toThrow(/verification failed/);
  });
});
