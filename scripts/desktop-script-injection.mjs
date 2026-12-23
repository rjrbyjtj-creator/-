export function injectDesktopScripts(content) {
  const headMatch = /<head(?:\s[^>]*)?>/i.exec(content);
  const htmlMatch = /<html(?:\s[^>]*)?>/i.exec(content);
  const openingTag = headMatch || htmlMatch;
  const insertionPoint = openingTag
    ? content.indexOf(">", openingTag.index) + 1
    : 0;

  const tags = [];
  if (!content.includes("/orbit-bridge.js")) {
    // This bridge must execute before inline page scripts read window.REPLIK_ORBIT.
    tags.push('<script src="/orbit-bridge.js"></script>');
  }
  if (!content.includes("/desktop-updater.js")) {
    tags.push('<script defer src="/desktop-updater.js"></script>');
  }
  if (!content.includes("/orbit-engine2.js")) {
    tags.push('<script defer src="/orbit-engine2.js"></script>');
  }
  if (!tags.length) return content;

  return content.slice(0, insertionPoint) +
    (insertionPoint > 0 ? "\n" : "") + tags.join("\n") + "\n" +
    content.slice(insertionPoint);
}
