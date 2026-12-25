// SHA-256 of each reviewed stable catalog-input.zip, keyed by release tag.
// Produce the archive with `tsx scripts/release.ts stable-input`, review that
// exact file, then add its digest here in the commit that will be tagged.
// A tag without an entry stops before anything is extracted or published.
export const stableInputs: Record<string, string> = {
  "v1.1.1": "de7251d7ebf1220869a64503879fe13098a2e14389bd41c7fdc1006f7262a52b",
  "v1.1.0": "c3e90f21e3b299ee385faf10eeb695d9e97689bfdf00754071f76a05fe25fd5f",
  "v1.0.0": "2f40b2a248e42b35feba0fd393e916766f5ea1c14eb16f8f8f71c790ad59cb2d",
};

const stableTag = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function releasePlan(
  tag: string,
  pkg: { version: string; name: string; mcpName: string },
  server: {
    version: string;
    name: string;
    packages: { registryType: string; identifier: string; version: string }[];
  },
  inputs: Record<string, string> = stableInputs,
) {
  if (!stableTag.test(tag))
    throw Error("Only stable vMAJOR.MINOR.PATCH tags can be released");
  if (tag !== "v" + pkg.version)
    throw Error("Release tag does not match package version");
  const entry = server.packages.find((p) => p.registryType === "npm");
  if (
    !pkg.mcpName ||
    server.name !== pkg.mcpName ||
    server.version !== pkg.version ||
    entry?.identifier !== pkg.name ||
    entry.version !== pkg.version
  )
    throw Error("MCP metadata does not match the npm package");
  const checksum = Object.hasOwn(inputs, tag) ? inputs[tag] : "";
  if (!/^[a-f0-9]{64}$/.test(checksum))
    throw Error("No reviewed catalog input digest for " + tag);
  return { version: pkg.version, checksum };
}
