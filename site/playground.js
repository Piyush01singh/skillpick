// Live search. The query is only ever held in memory: no requests, storage,
// analytics or address changes depend on it.
import { createIndex, search } from "./search.js";

const get = (id) => document.getElementById(id);
const input = get("own-task");
const status = get("own-status");
const box = get("own-results");
const hits = get("own-hits");
const screen = document.querySelector(".screen");
const footer = document.querySelector(".console-footer");
const announce = (text) => (get("announcement").textContent = text);

let index;
let loading;
let timer;

function load() {
  loading ??= fetch("search-index.json")
    .then((response) => {
      if (!response.ok) throw Error("Missing index");
      return response.json();
    })
    .then((data) => {
      index = createIndex(data);
      run();
    })
    .catch(() => {
      loading = undefined;
      status.textContent =
        "Live search couldn’t load. Check your connection and type again, or browse the recorded examples below.";
      announce(status.textContent);
    });
  return loading;
}

function make(tag, text, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

function command(text, label) {
  const row = make("div", "", "command");
  const button = make("button", "Copy", "copy");
  button.type = "button";
  button.setAttribute("aria-label", label);
  const glyph = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  glyph.setAttribute("class", "icon");
  glyph.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(glyph.namespaceURI, "use");
  use.setAttribute("href", "#copy");
  glyph.append(use);
  button.prepend(glyph);
  row.append(make("code", text), button);
  // Shared with the other copy buttons, defined in app.js.
  globalThis.bindCopy(button);
  return row;
}

function card(result) {
  const item = document.createElement("article");
  const info = make("div", "", "hit-info");
  const link = make("a", result.name);
  link.href = result.url;
  link.rel = "noopener noreferrer";
  const title = make("div", "", "hit-title");
  title.append(link, make("span", result.license, "link-only"));
  info.append(
    title,
    make("p", result.description, "summary"),
    make("p", "Matched: " + result.why + " · Source: " + result.repo),
  );
  const notes = [
    result.hasScripts && "Includes scripts",
    result.caution && "Review before use",
  ].filter(Boolean);
  if (notes.length) info.append(make("p", notes.join(" · "), "warning"));
  info.append(
    command("skillpick use " + result.id, "Copy load command: " + result.name),
  );
  item.append(info);
  return item;
}

// Recorded examples stay visible whenever nothing has been typed.
function recorded(show) {
  screen.classList.toggle("searching", !show);
  footer.hidden = !show;
}

function run() {
  const query = input.value.trim();
  if (!query) {
    recorded(true);
    box.hidden = true;
    status.textContent = "";
    return;
  }
  recorded(false);
  if (!index) {
    status.textContent = "Loading the search index…";
    return load();
  }
  const { results, excluded, uncovered } = search(index, query);
  hits.replaceChildren(...results.map(card));
  if (results.length) {
    const copy = make("button", "Copy public source links", "copy-links");
    const links = results.map((r) => r.name + " — " + r.url).join("\n");
    copy.type = "button";
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(links);
        copy.textContent = "Links copied";
        announce("Copied public links only. Your task was omitted.");
      } catch {
        const field = make("textarea");
        field.value = links;
        field.readOnly = true;
        field.setAttribute("aria-label", "Public source links to copy");
        copy.replaceWith(field);
        field.select();
      }
    });
    hits.append(copy);
  }
  const notes = [
    results.length
      ? results.length + (results.length === 1 ? " match" : " matches")
      : "No confident match. Name the technology and what you want to do, or try the CLI.",
  ];
  if (excluded.length) notes.push("Excluded: " + excluded.join(", "));
  if (uncovered.length) notes.push("Not covered: " + uncovered.join("; "));
  status.textContent = notes.join(" · ");
  // Quote only characters every common shell passes through unchanged.
  const safe = query.replace(/[^\p{L}\p{N} ,.+?#:/'()-]/gu, " ").trim();
  if (safe)
    hits.append(
      command(
        'npx -y @piyush01singh/skillpick@latest try "' +
          safe.replace(/\s+/g, " ") +
          '"',
        "Copy CLI search command",
      ),
    );
  box.hidden = false;
  announce(
    status.textContent +
      (results.length ? ": " + results.map((r) => r.name).join(", ") : ""),
  );
}

get("live").hidden = false;
for (const button of document.querySelectorAll("[data-task]")) {
  button.addEventListener("click", () => {
    clearTimeout(timer);
    input.value = button.dataset.task;
    input.focus();
    run();
  });
}
input.addEventListener("focus", load, { once: true });
input.addEventListener("input", () => {
  clearTimeout(timer);
  timer = setTimeout(run, 250);
});
input.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    clearTimeout(timer);
    run();
  }
});

if (
  "serviceWorker" in navigator &&
  (location.protocol === "https:" || location.hostname === "localhost")
)
  navigator.serviceWorker.register("sw.js").catch(() => {});
