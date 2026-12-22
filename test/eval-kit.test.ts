import { expect, it } from "vitest";
import { areas, combine, need, page } from "../scripts/eval-kit";
import { fingerprintCorpus } from "../benchmarks/independence";
import { fixtures } from "./fixtures/catalog";

// Placeholder words exercise the checks. They are not evaluation examples.
const skills = fixtures;
const training = fingerprintCorpus(["training sentinel"]);
const catalog = JSON.parse(
  page(skills).match(/type="application\/json">(.*?)<\/script>/s)![1],
).catalog;
const words = (n: number) =>
  [1, 2, 3, 4, 5].map((k) => "z" + (n * 10 + k).toString(36) + "q").join(" ");
const file = (reviewer: number) => ({
  kit: 1,
  catalog,
  reviewer: "Reviewer " + reviewer,
  area: reviewer,
  positives: Array.from({ length: need.positives }, (_, i) => ({
    task: words(reviewer * 1000 + i),
    id: skills[0].id,
    family: skills[0].family,
  })),
  negatives: Array.from({ length: need.negatives }, (_, i) => ({
    task: words(reviewer * 1000 + 500 + i),
  })),
});
const run = (files: unknown[], seen: string[] = []) =>
  combine(
    files.map((f, i) => ({ name: i + ".json", text: JSON.stringify(f) })),
    skills,
    seen,
    training,
  );
const four = () => areas.map((_, i) => file(i));

it("turns four complete answer files into both evaluation sets", () => {
  const out = run(four());
  expect(out.problems).toEqual([]);
  expect(out.golden.trim().split("\n")).toHaveLength(168);
  expect(out.negatives.trim().split("\n")).toHaveLength(56);
});

it("points at the reviewer's task without printing it", () => {
  const files = four();
  const task = files[2].positives[4].task;
  const text = run(files, [task]).problems.join("\n");
  expect(text).toContain("2.json task 5");
  expect(text).not.toContain(task);
});

it("rejects missing answers, repeats, other catalogs and wrong files", () => {
  expect(run(four().slice(1)).problems.join()).toMatch(/Need 150 positives/);
  const files = four();
  files[1].reviewer = files[0].reviewer;
  files[3].catalog = "other";
  const text = run([...files, { hello: 1 }]).problems.join("\n");
  expect(text).toMatch(/1\.json is a second file/);
  expect(text).toMatch(/3\.json was made with a different catalog/);
  expect(text).toMatch(/4\.json is not an answers file/);
  const unknown = four();
  unknown[0].positives[0].id = "no/such/skill";
  expect(run(unknown).problems.join()).toMatch(/Unknown, disabled/);
});

it("keeps catalog text from closing the page's data block", () => {
  const html = page([{ ...skills[0], description: "</script><b>$&" }]);
  expect(html).not.toContain("</script><b>");
  expect(html).toContain("\\u003c/script>\\u003cb>$&");
});
