# Search and identity details

The site in this repository is the built output of the 3D portfolio. `identity.json` is the one place for the words search engines rely on: names, roles, titles, descriptions, timeline and sitemap dates.

- `node tools/seo/apply.mjs` writes those details into the built pages and the homepage's app code. Run it after copying in a new build. It is safe to run twice, and it stops with an error if the build no longer matches what it expects.
- `node tools/seo/check.mjs` checks titles, canonicals, the sitemap, structured data and every local link. Add `https://abshan.in` to check the live responses too.

A new build also must not delete `googlea504e7fb5acd8cc2.html`, `404.html`, `photos/` or `tools/`.
