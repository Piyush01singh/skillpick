// A new preview needs an explicitly reviewed, model-free input archive.
const pins: Record<string, string> = {
  "v1.0.0-preview.1":
    "dad5f4472e1f76fb984e8e518098ca90b7df2b58be591152ac7652a993ebbfa6",
  "v1.0.0-preview.2":
    "eb297b5e2b8ecdefe1149f99f8c281a8587e9cd2e2dfa5630d34f91771a5f0a6",
  "v1.0.0-preview.3":
    "fc6c391c37c85fc261dbea12821e430741517d363744109602be9c74bb09eb1f",
  "v1.0.0-preview.4":
    "987075685f352c816611bbc2f37e28b299f86af25a7c0f30baffb38944a3f671",
};

export function releasePlan(
  tag: string,
  pkg: { version: string; name: string; mcpName: string },
  server: {
    version: string;
    name: string;
    packages: { registryType: string; identifier: string; version: string }[];
  },
) {
  if (tag !== "v" + pkg.version)
    throw Error("Release tag does not match package version");
  const stable = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag);
  const checksum = pins[tag];
  if (
    !stable &&
    (!/^v\d+\.\d+\.\d+-preview\.\d+$/.test(tag) ||
      !/^[a-f0-9]{64}$/.test(checksum))
  )
    throw Error("Unapproved prerelease or missing catalog checksum");
  const entry = server.packages.find((p) => p.registryType === "npm");
  if (
    !pkg.mcpName ||
    server.name !== pkg.mcpName ||
    server.version !== pkg.version ||
    entry?.identifier !== pkg.name ||
    entry.version !== pkg.version
  )
    throw Error("MCP metadata does not match the npm package");
  return { channel: stable ? "stable" : "preview", checksum: checksum ?? "" };
}
