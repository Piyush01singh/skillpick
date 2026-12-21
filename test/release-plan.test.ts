import { it, expect } from "vitest";
import pkg from "../package.json";
import server from "../server.json";
import { releasePlan, stableInputs } from "../scripts/release-plan";

const digest = "a".repeat(64);
type Args = Parameters<typeof releasePlan>;
function at(version: string): [Args[0], Args[1], Args[2]] {
  return [
    "v" + version,
    { ...pkg, version },
    { ...server, version, packages: [{ ...server.packages[0], version }] },
  ];
}

it("releases a stable tag only with a reviewed catalog digest", () => {
  expect(releasePlan(...at("1.0.0"), { "v1.0.0": digest })).toEqual({
    version: "1.0.0",
    checksum: digest,
  });
  const rejected: Record<string, string>[] = [
    {},
    { "v1.0.0": "abc" },
    { "v1.0.1": digest },
  ];
  for (const inputs of rejected)
    expect(() => releasePlan(...at("1.0.0"), inputs)).toThrow(/digest/i);
});
it("refuses every tag that is not exactly vMAJOR.MINOR.PATCH", () => {
  for (const version of [
    "1.0.0-preview.4",
    "1.0.0-preview.5",
    "1.0.0-rc.1",
    "1.0.0+build",
    "01.0.0",
    "1.0",
    "1.0.0 ",
  ])
    expect(() =>
      releasePlan(...at(version), { ["v" + version]: digest }),
    ).toThrow(/stable/i);
});
it("rejects mismatched tags, namespaces and npm versions before release", () => {
  const [tag, p, s] = at("1.0.0");
  const pins = { [tag]: digest };
  expect(() => releasePlan("v1.0.1", p, s, pins)).toThrow(/tag/i);
  for (const invalid of [
    { ...s, name: "wrong" },
    { ...s, version: "0.0.0" },
    { ...s, packages: [{ ...s.packages[0], version: "0.0.0" }] },
  ])
    expect(() => releasePlan(tag, p, invalid, pins)).toThrow(/metadata/i);
});
it("keeps only well formed digests in the committed list", () => {
  for (const [tag, sha] of Object.entries(stableInputs)) {
    expect(tag).toMatch(/^v\d+\.\d+\.\d+$/);
    expect(sha).toMatch(/^[a-f0-9]{64}$/);
  }
});
