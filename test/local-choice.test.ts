import { expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { Lexicon } from "../packages/core/src/lexicon";
import {
  rankLocal,
  withLocal,
  type LocalSkill,
} from "../packages/core/src/local";
const guide = (name: string, description: string): LocalSkill => ({
  id: "local/project/" + name,
  name,
  description,
  scope: "project",
  dir: "",
  triggers: [],
  agents: [],
  files: [],
  hasScripts: false,
  license: "",
});
const general = guide("alpha-tools", "Prepare warehouse exports");
const specific = guide(
  "beta-tools",
  "Prepare warehouse exports grouped by shipment carrier",
);
const choices = [general, specific];
// Hold semantic similarity fixed so only the ordering evidence varies.
const words = new Lexicon(readFileSync("packages/core/lexicon.bin"));
words.embed = () => new Float32Array([1]);
words.describe = (name) =>
  new Float32Array([name === general.name ? 0.52 : 0.48]);
const query = "Prepare warehouse exports grouped by shipment carrier";
test("orders competing local results by distinct corroborating terms", () => {
  const result = rankLocal(query, choices, {}, words);
  expect(result.map((x) => x.s.id)).toEqual([specific.id, general.id]);
  expect(
    rankLocal("warehouse warehouse warehouse", choices, {}, words)[0].s,
  ).toBe(general);
  expect(
    rankLocal(query, choices, { blocked: [specific.id] }, words).map(
      (x) => x.s,
    ),
  ).toEqual([general]);
  expect(rankLocal(query, choices, { pinned: [general.id] }, words)[0].s).toBe(
    general,
  );
  expect(
    rankLocal("Use alpha-tools to " + query, choices, {}, words)[0].s,
  ).toBe(general);
});
test("local evidence cannot move a weaker guide ahead of the public confidence gate", () => {
  const publicPick = { name: "public", id: "public/one", confidence: 0.89 };
  const reply = { engine: "hybrid", results: [publicPick] } as Parameters<
    typeof withLocal
  >[0];
  const mixed = withLocal(reply, query, {}, choices, words);
  expect(mixed.results.map((x) => x.id)).toEqual([
    general.id,
    publicPick.id,
    specific.id,
  ]);
});
