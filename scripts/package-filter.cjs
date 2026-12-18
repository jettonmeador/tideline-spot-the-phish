/* Preview-only markup (Open Graph tags, links to the manager guide and the
   zip itself) sits between <!-- preview-only --> and <!-- /preview-only -->
   in index.html. It is useful on the public preview but has no place inside
   an LMS, so the SCORM package leaves it out. Used by scripts/build.cjs and
   tests/package.test.cjs. */
function forPackage(name, data) {
  if (!name.endsWith(".html")) return data;
  const html = data.toString("utf8");
  const out = html.replace(/[ \t]*<!-- preview-only[^>]*-->[\s\S]*?<!-- \/preview-only -->[ \t]*\n?/g, "");
  if (/preview-only/.test(out)) throw new Error(`${name}: unmatched preview-only marker`);
  return Buffer.from(out, "utf8");
}
module.exports = { forPackage };
