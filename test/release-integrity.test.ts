import { it, expect } from "vitest";
import {
  integrity,
  published,
  registryState,
} from "../scripts/release-integrity";

it("publishes only when the version is absent or already identical", () => {
  const local = integrity(Buffer.from("tarball"));
  expect(local).toMatch(/^sha512-[A-Za-z0-9+/=]+$/);
  expect(registryState("", local)).toBe("absent");
  expect(registryState(local, local)).toBe("match");
  expect(() => registryState(integrity(Buffer.from("other")), local)).toThrow(
    /different bytes/,
  );
});
it("treats only a missing version as absent", () => {
  const fail = (stderr: string) => () => {
    throw Object.assign(Error("npm"), { stderr, stdout: "" });
  };
  expect(published("a@1.0.0", () => "\n")).toBe("");
  expect(published("a@1.0.0", () => "sha512-x\n")).toBe("sha512-x");
  expect(published("a@1.0.0", fail("npm error code E404"))).toBe("");
  expect(() => published("a@1.0.0", fail("ETIMEDOUT"))).toThrow(/registry/);
});
