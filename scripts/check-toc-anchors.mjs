const html = await fetch('http://127.0.0.1:3000/posts/xss-test').then((r) => r.text());
const headingIds = [...html.matchAll(/<h([23])[^>]*\sid="([^"]+)"/g)].map((m) => m[2]);
const tocBlock = html.match(/目录[\s\S]*?<\/aside>/)?.[0] || html;
const tocHrefs = [...tocBlock.matchAll(/href="#([^"]+)"/g)].map((m) => decodeURIComponent(m[1]));
const missing = tocHrefs.filter((href) => !headingIds.includes(href));
const result = {
  headingIds,
  tocHrefs,
  missing,
  aligned: tocHrefs.length > 0 && missing.length === 0 && tocHrefs.every((href, i) => href === headingIds[i]),
  hasCopy: html.includes('复制'),
  hasCanonical: html.includes('canonical'),
  hasSeoTitle: html.includes('XSS SEO Title'),
  hasScriptInProse: /<script[\s>][\s\S]*alert\(1\)/i.test(html) || /<script>alert/i.test(html),
  hasJsHref: /href=["']javascript:/i.test(html),
  hasOnerror: /onerror=/i.test(html),
};
console.log(JSON.stringify(result, null, 2));
if (!result.aligned || result.hasScriptInProse || result.hasJsHref || result.hasOnerror || !result.hasCopy || !result.hasCanonical) {
  process.exit(1);
}
