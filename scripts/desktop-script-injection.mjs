export function injectDesktopScripts(content) {
  // Remove obsolete engine2 controller references from legacy bundled HTML.
  content = content.replace(/<script\b[^>]*src=["'][^"']*orbit-engine2\.js[^"']*["'][^>]*>\s*<\/script>/gi, "");
  // Remove stale MARK UI tags from older pages; MARK must not mutate REPLIK DOM.
  content = content.replace(/<script\b[^>]*src=["'][^"']*mark-embedded\.js[^"']*["'][^>]*>\s*<\/script>/gi, "");
  const headMatch = /<head(?:\s[^>]*)?>/i.exec(content);
  const htmlMatch = /<html(?:\s[^>]*)?>/i.exec(content);
  const openingTag = headMatch || htmlMatch;
  const insertionPoint = openingTag ? content.indexOf(">", openingTag.index) + 1 : 0;
  const tags = [];
  if (!content.includes("/orbit-bridge.js")) tags.push('<script src="/orbit-bridge.js"></script>');
  if (!content.includes("/desktop-updater.js")) tags.push('<script defer src="/desktop-updater.js"></script>');
  if (!tags.length) return content;
  return content.slice(0, insertionPoint) + (insertionPoint > 0 ? "\n" : "") +
    tags.join("\n") + "\n" + content.slice(insertionPoint);
}
