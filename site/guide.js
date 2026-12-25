// Keep the examples useful even in browsers without clipboard permission.
for (const block of document.querySelectorAll(".page pre")) {
  const code = block.querySelector("code");
  if (!code || !block.hasAttribute("data-copy")) continue;
  const wrap = document.createElement("div");
  wrap.className = "snippet";
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Copy";
  button.setAttribute("aria-live", "polite");
  block.replaceWith(wrap);
  wrap.append(button, block);
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = "Copied";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = "Copy selected text";
    }
    setTimeout(() => {
      button.textContent = "Copy";
    }, 2000);
  });
}
