import { it, expect } from "vitest";
import pkg from "../package.json";
import server from "../server.json";
import { releasePlan } from "../scripts/release-plan";

it("keeps previews behind the pinned preview gate", () => {
  const version = "1.0.0-preview.3";
  const plan = releasePlan(
    "v" + version,
    { ...pkg, version },
    { ...server, version, packages: [{ ...server.packages[0], version }] },
  );
  expect(plan.channel).toBe("preview");
  expect(plan.checksum).toMatch(/^[a-f0-9]{64}$/);
  for (const version of ["1.0.0-preview.999", "1.0.0-rc.1"]) {
    expect(() =>
      releasePlan(
        "v" + version,
        { ...pkg, version },
        { ...server, version, packages: [{ ...server.packages[0], version }] },
      ),
    ).toThrow(/unapproved/i);
  }
});
it("rejects mismatched tags, namespaces and npm versions before release", () => {
  expect(() => releasePlan("v0.0.0", pkg, server)).toThrow(/tag/i);
  for (const invalid of [
    { ...server, name: "wrong" },
    { ...server, version: "0.0.0" },
    { ...server, packages: [{ ...server.packages[0], version: "0.0.0" }] },
  ]) {
    expect(() => releasePlan("v" + pkg.version, pkg, invalid)).toThrow(
      /metadata/i,
    );
  }
});
it("selects independent production checks for stable versions", () => {
  const version = "1.0.0";
  expect(
    releasePlan(
      "v" + version,
      { ...pkg, version },
      { ...server, version, packages: [{ ...server.packages[0], version }] },
    ).channel,
  ).toBe("stable");
});
