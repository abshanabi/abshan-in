// Checks the built site's pages for search problems. Needs only Node:  node tools/seo/check.mjs
// Add a web address to check the live site's responses too:             node tools/seo/check.mjs https://abshan.in
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const id = JSON.parse(fs.readFileSync(path.join(root, 'tools/seo/identity.json'), 'utf8'));
const PERSON = `${id.site}#person`, has = (f) => fs.existsSync(path.join(root, f)), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const walk = (d = '') => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => e.name.startsWith('.') || ['tools', 'build', 'assets'].includes(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : e.name === 'index.html' ? [path.join(d, e.name)] : []);
const text = (s) => s.slice(s.indexOf('<body')).replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const pages = walk(), sitemap = read('sitemap.xml'), listed = [...sitemap.matchAll(/<url><loc>([^<]+)/g)].map((m) => m[1]);
const titles = new Map(), descs = new Map(), people = new Map(), bodies = new Map();

for (const f of pages) {
  const s = read(f), url = id.site + f.replace(/index\.html$/, ''), one = (re) => [...s.matchAll(re)].map((m) => m[1]);
  const noindex = /<meta name="robots" content="[^"]*noindex/.test(s), canon = one(/<link rel="canonical" href="([^"]*)"/g), title = one(/<title>([^<]*)<\/title>/g), desc = one(/<meta name="description" content="([^"]*)"/g);
  ok(canon.length === 1 && canon[0] === url, `${f}: canonical is ${canon}`);
  ok(title.length === 1 && title[0], `${f}: needs one title`); ok(desc.length === 1 && desc[0], `${f}: needs one description`);
  ok(listed.includes(url) !== noindex, `${f}: ${noindex ? 'is noindex but in' : 'is missing from'} the sitemap`);
  ok(!titles.has(title[0]), `${f}: same title as ${titles.get(title[0])}`); titles.set(title[0], f);
  ok(!descs.has(desc[0]), `${f}: same description as ${descs.get(desc[0])}`); descs.set(desc[0], f);
  if (f !== 'play/index.html') ok(one(/<h1[^>]*>(.*?)<\/h1>/gs).length === 1, `${f}: needs one h1`);
  const t = text(s); ok(!bodies.has(t), `${f}: same text as ${bodies.get(t)}`); bodies.set(t, f);
  for (const tag of s.match(/<img\b[^>]*>/g) ?? []) ok(/\balt="/.test(tag), `${f}: image without alt text: ${tag.slice(0, 90)}`);
  for (const [, body] of s.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    let d; try { d = JSON.parse(body); } catch (e) { ok(false, `${f}: JSON-LD does not parse: ${e.message}`); continue; }
    const g = d['@graph'], ids = g.map((x) => x['@id']).filter(Boolean);
    ok(new Set(ids).size === ids.length, `${f}: an id is defined twice`);
    for (const p of g.filter((x) => x['@type'] === 'Person')) { ok(p['@id'] === PERSON && p.name === id.person.name, `${f}: a second person`); people.set(f, JSON.stringify(p.jobTitle)); ok(!p.sameAs.some((u) => /chefhorecana|cybermound|iamtraveller/.test(u)), `${f}: sameAs lists a company`); }
    for (const q of g.find((x) => x['@type'] === 'FAQPage')?.mainEntity ?? []) ok(t.includes(q.acceptedAnswer.text), `${f}: FAQ answer not on the page: ${q.name}`);
  }
  // Every local link, image and file exists, and every #section on another page does too.
  for (const [, raw] of s.replace(/<script(?![^>]*\bsrc=)[\s\S]*?<\/script>/g, '').matchAll(/\b(?:href|src|content)="([^"]+)"/g)) {
    if (/^#[0-9a-f]{6}$/.test(raw)) continue; if (!/^(\.|\/|#|https:\/\/abshan\.in)/.test(raw) && !/^[\w-]+\.(css|js|jpg|png|woff2)$/.test(raw)) continue;
    const u = new URL(raw, url); if (u.origin + '/' !== id.site) continue;
    let p = decodeURIComponent(u.pathname).slice(1); if (p === '' || p.endsWith('/')) p += 'index.html';
    ok(has(p), `${f}: broken link ${raw}`);
    if (u.hash && u.hash !== '#play' && p.endsWith('.html') && has(p)) ok(read(p).includes(`id="${u.hash.slice(1)}"`), `${f}: no such section ${raw}`);
  }
}
ok(new Set(people.values()).size === 1, `job titles differ between pages: ${[...people.keys()]}`);
for (const u of listed) ok(has(u.slice(id.site.length) + 'index.html'), `sitemap: no page for ${u}`);
for (const [, u] of sitemap.matchAll(/<image:loc>([^<]+)/g)) ok(has(u.slice(id.site.length)), `sitemap: no image ${u}`);
ok(/Sitemap: https:\/\/abshan\.in\/sitemap\.xml/.test(read('robots.txt')) && !/Disallow: \//.test(read('robots.txt')), 'robots.txt blocks pages or lost its sitemap');
ok(has('googlea504e7fb5acd8cc2.html'), 'the Search Console verification file is gone');

// The homepage's own words must be in the HTML and in the app that redraws it.
const home = read('index.html'), app = read(home.match(/src="\.\/(build\/index-[^"]+\.js)"/)[1]);
for (const w of [id.person.intro, id.person.tagline, id.person.portraitAlt]) { ok(home.includes(w), `homepage HTML lacks: ${w}`); ok(app.includes(w), `homepage app lacks: ${w}`); }
ok(home.includes(`<h1>${id.person.name}</h1>`), 'homepage h1');

if (process.argv[2]) {
  const at = new URL(process.argv[2]).origin;
  for (const u of listed) { const r = await fetch(u.replace(id.site, at + '/'), { redirect: 'manual' }); ok(r.status === 200, `${u}: status ${r.status}`); ok(!/noindex/.test(r.headers.get('x-robots-tag') ?? ''), `${u}: noindex header`); }
  const r = await fetch(`${at}/no-such-page-check/`); ok(r.status === 404, `missing pages answer ${r.status}, not 404`);
}
console.log(`${n - bad} of ${n} checks passed on ${pages.length} pages`); process.exit(bad ? 1 : 0);
