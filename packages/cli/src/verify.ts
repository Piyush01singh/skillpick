import { createHash } from "node:crypto";
import { bundleFromJSON } from "@sigstore/bundle";
import { TrustedRoot } from "@sigstore/protobuf-specs";
import { toSignedEntity, toTrustMaterial, Verifier } from "@sigstore/verify";
// Public-good Sigstore trust root, obtained through TUF by
// scripts/refresh-trusted-root.mjs and pinned into each published package.
import trustedRoot from "./sigstore-trusted-root.json";

export const issuer = "https://token.actions.githubusercontent.com";
export function identity(version: string) {
  return (
    "https://github.com/Piyush01singh/skillpick/.github/workflows/release.yml@refs/tags/v" +
    version
  );
}

// `cosign sign-blob --bundle` writes this layout unless cosign is asked for a
// Sigstore bundle. Restate it as a v0.1 bundle so one verifier handles both.
function fromCosign(signature: any, artifact: Buffer) {
  const { Payload, SignedEntryTimestamp } = signature.rekorBundle;
  const pem = Buffer.from(signature.cert, "base64").toString();
  const certificate = pem.replace(/-----[^-]+-----|\s/g, "");
  return {
    mediaType: "application/vnd.dev.sigstore.bundle+json;version=0.1",
    verificationMaterial: {
      x509CertificateChain: { certificates: [{ rawBytes: certificate }] },
      tlogEntries: [
        {
          logIndex: String(Payload.logIndex),
          logId: {
            keyId: Buffer.from(Payload.logID, "hex").toString("base64"),
          },
          kindVersion: { kind: "hashedrekord", version: "0.0.1" },
          integratedTime: String(Payload.integratedTime),
          inclusionPromise: { signedEntryTimestamp: SignedEntryTimestamp },
          canonicalizedBody: Payload.body,
        },
      ],
    },
    messageSignature: {
      messageDigest: {
        algorithm: "SHA2_256",
        digest: createHash("sha256").update(artifact).digest("base64"),
      },
      signature: signature.base64Signature,
    },
  };
}

// Offline verification: certificate chain, certificate transparency, Rekor
// entry, signature and the exact release workflow identity for this version.
export function verifyReleaseSignature(
  artifact: Buffer,
  signature: Buffer,
  version: string,
  root: unknown = trustedRoot,
) {
  const expected = identity(version);
  try {
    const raw = JSON.parse(signature.toString());
    const bundle = bundleFromJSON(
      raw.base64Signature ? fromCosign(raw, artifact) : raw,
    );
    if (bundle.content.$case !== "messageSignature")
      throw Error("Not an artifact signature");
    const signer = new Verifier(toTrustMaterial(TrustedRoot.fromJSON(root)), {
      ctlogThreshold: 1,
      tlogThreshold: 1,
    }).verify(toSignedEntity(bundle, artifact), { extensions: { issuer } });
    // The library's subject policy is a pattern match, so compare exactly.
    if (signer.identity?.subjectAlternativeName !== expected)
      throw Error(
        "Signed by " + (signer.identity?.subjectAlternativeName ?? "nobody"),
      );
  } catch (error) {
    throw Error(
      "Release signature verification failed for v" +
        version +
        ". The active catalog is unchanged. (" +
        (error instanceof Error ? error.message : String(error)) +
        ")",
    );
  }
}
