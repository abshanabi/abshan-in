// Applies the identity and search details in identity.json to the built site.
// Run after every new build of the 3D site is copied here:  node tools/seo/apply.mjs && node tools/seo/check.mjs
// Safe to run twice. It stops with an error if the build has changed shape, so nothing is skipped silently.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const id = JSON.parse(fs.readFileSync(path.join(root, 'tools/seo/identity.json'), 'utf8'));
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const write = (f, s) => { if (s !== read(f)) { fs.writeFileSync(path.join(root, f), s); console.log('updated', f); } };
const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const PERSON = `${id.site}#person`;

/** Replaces `from` with `to` exactly once, or does nothing if `to` is already there. */
function swap(s, from, to, what) {
  if (s.includes(to)) return s;
  if (s.split(from).length !== 2) throw new Error(`${what}: expected one match, found ${s.split(from).length - 1}`);
  return s.replace(from, () => to);
}
/** Replaces the one match of a pattern. */
function put(s, re, to, what) {
  if (!re.test(s)) throw new Error(`${what}: not found`);
  return s.replace(re, () => to);
}

const style = `<style id="seo-style">.qp .qp-site{grid-column:1/-1;margin-top:36px}.qp .qp-site ul{margin-top:0;padding:0}.qp-roles,.qp-role{--gold:#86600f}#work .qp-wide{max-width:760px}.qp-head nav{flex-wrap:wrap}.qp .qp-hero h1+.qp-lead{margin-bottom:0}@media (max-width:820px){.qp-head nav{justify-content:flex-start;gap:4px 18px}}</style>`;
const siteNav = `<nav class="qp-site" aria-label="All pages"><ul>${id.footerLinks.map(([t, h]) => `<li><a href="${h}">${t}</a></li>`).join('')}</ul></nav>`;

const pages = ['index.html', 'about/index.html', 'portfolio/index.html', 'chef-horecana/index.html', 'cybermound/index.html', 'play/index.html', 'photos/index.html',
  ...fs.readdirSync(path.join(root, 'projects')).map((d) => `projects/${d}/index.html`)];

function head(s, f) {
  const p = id.pages[f];
  if (!p) return s;
  s = put(s, /<title>[^<]*<\/title>/, `<title>${attr(p.title)}</title>`, `${f} title`);
  const meta = (key, name, v) => { s = put(s, new RegExp(`<meta ${key}="${name}" content="[^"]*"( ?/?)>`), `<meta ${key}="${name}" content="${attr(v)}" />`, `${f} ${name}`); };
  meta('name', 'description', p.description); meta('property', 'og:title', p.title); meta('property', 'og:description', p.description);
  if (p.share) {
    s = s.replace(/ *<meta property="og:image:(width|height|alt)"[^>]*>\n/g, '');
    const i = id.shareImage;
    s = put(s, /<meta property="og:image" content="[^"]*" ?\/?>/, `<meta property="og:image" content="${i.url}" />\n  <meta property="og:image:width" content="${i.width}" />\n  <meta property="og:image:height" content="${i.height}" />\n  <meta property="og:image:alt" content="${attr(i.alt)}" />`, `${f} og:image`);
  }
  return s;
}

/** One description of Abshan and of the website, the same on every page that has one. */
function jsonld(s, f) {
  return s.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/, (_, body) => {
    const d = JSON.parse(body);
    for (const n of d['@graph']) {
      if (n['@id'] === PERSON) { n.alternateName = id.person.alternateName; n.jobTitle = id.person.jobTitle; }
      const site = n['@type'] === 'WebSite' ? n : n.isPartOf;
      if (site?.['@type'] === 'WebSite') Object.assign(site, { name: id.website.name, alternateName: id.website.alternateName });
      if (n['@type'] === 'ProfilePage') n.name = id.pages['about/index.html'].title;
    }
    const add = (n) => { d['@graph'] = d['@graph'].filter((x) => x['@id'] !== n['@id']); d['@graph'].push(n); };
    const base = (f2, at, type) => ({ '@type': type, '@id': at, url: id.site + f2.replace('index.html', ''), name: id.pages[f2].title, isPartOf: { '@id': `${id.site}#website` }, about: { '@id': PERSON } });
    if (f === 'index.html') add(base(f, `${id.site}#webpage`, 'WebPage'));
    if (f === 'portfolio/index.html') add({ ...base(f, `${id.site}portfolio/#page`, 'CollectionPage'), hasPart: projects().map((p) => ({ '@type': p.type, '@id': `${p.url}#work`, name: p.name, url: p.url })) });
    const faq = d['@graph'].find((n) => n['@type'] === 'FAQPage');
    if (faq && !faq.mainEntity.some((q) => q.name === same[0])) faq.mainEntity.splice(1, 0, { '@type': 'Question', name: same[0], acceptedAnswer: { '@type': 'Answer', text: same[1] } });
    return `<script type="application/ld+json">${JSON.stringify(d).replace(/</g, '\\u003c')}</script>`;
  });
}
const same = ['Is Abshan the same person as Abshan K?', 'Yes. Abshan is the short name he goes by, and Abshan K is the name he uses professionally.'];

/** The projects, read from their own pages so the two never disagree. Newest first. */
function projects() {
  const order = ['beyond-the-horizon', 'open-world', 'puzzle-game', 'runner', 'cybermound-site'];
  const all = fs.readdirSync(path.join(root, 'projects'));
  for (const d of all) if (!order.includes(d)) order.push(d);
  return order.filter((d) => all.includes(d)).map((slug) => {
    const s = read(`projects/${slug}/index.html`), [, top, body] = s.match(/<section class="qp-text">(.*?)<\/section><section class="qp-text">(.*?)<\/section>/s);
    return {
      slug, url: `${id.site}projects/${slug}/`, name: top.match(/<h1>(.*?)<\/h1>/)[1], lead: top.match(/qp-lead">(.*?)<\/p>/)[1],
      image: top.match(/src="\.\.\/\.\.\/([^"]*)"/)[1], alt: top.match(/alt="([^"]*)"/)[1],
      text: [...body.matchAll(/<p>(.*?)<\/p>/g)].map((m) => m[0]).join(''), facts: body.match(/<dl class="qp-facts">.*?<\/dl>/s)[0],
      type: s.match(/"@type":"(\w+)","@id":"[^"]*#work"/)[1],
    };
  });
}

function portfolioMain(s) {
  const skills = s.match(/<section id="skills">.*?<\/section>/s)[0];
  const list = projects().map((p) => `<section class="qp-text" id="${p.slug}"><h2><a href="../projects/${p.slug}/">${p.name}</a></h2><p class="qp-lead">${p.lead}</p>${p.text}${p.facts}<a href="../projects/${p.slug}/"><img class="qp-wide" src="../${p.image}" alt="${p.alt}" width="1600" height="900" loading="lazy"/></a></section>`).join('');
  return `<main><section class="qp-text" id="about"><h1>Projects by Abshan K</h1><p class="qp-lead">Games, 3D websites and the playable world this site is built around, with what Abshan did on each, the tools and the years.</p><p>For who he is, read <a href="../about/">his biography</a>. For the businesses, see <a href="#ventures">ventures</a> below.</p></section><div id="work">${list}</div><section class="qp-text" id="ventures"><h2>Ventures</h2><ul class="qp-points"><li><a href="../chef-horecana/">Chef HORECANA</a>: co-founder, leading strategy, finance and technology.</li><li><a href="../cybermound/">CyberMound</a>: founder, since August 2021.</li></ul></section>${skills}</main>`;
}

const homeMenu = [['About', './about/'], ['Ventures', '#ventures'], ['Projects', './portfolio/'], ['Photos', './photos/'], ['Contact', '#contact']];

write('ml/index.html', jsonld(read('ml/index.html'), 'ml/index.html')); // noindex, so only its description of Abshan is kept in step
for (const f of pages) {
  let s = read(f);
  s = jsonld(head(s, f), f);
  if (s.includes('class="qp"')) {
    s = s.includes('<style id="seo-style">') ? put(s, /<style id="seo-style">.*?<\/style>/s, style, f) : swap(s, '</head>', `  ${style}\n</head>`, `${f} style`);
    s = s.replace(/<nav class="qp-site".*?<\/nav>/s, '');
    s = put(s, /<\/div><\/footer>/, `${siteNav}</div></footer>`, `${f} footer`);
    if (f !== 'index.html') {
      // The name in the header leads to the official homepage, opened at its readable version.
      s = put(s, /<a class="qp-name" href="[^"]*">/, '<a class="qp-name" href="/#about">', `${f} name link`);
      const up = '../'.repeat(f.split('/').length - 1);
      s = put(s, /<nav aria-label="(Pages|Sections)">.*?<\/nav>/s, `<nav aria-label="Pages"><a href="${up}about/">About</a><a href="${up}chef-horecana/">Chef HORECANA</a><a href="${up}cybermound/">CyberMound</a><a href="${up}portfolio/">Projects</a><a href="${up}photos/">Photos</a></nav>`, `${f} menu`);
    }
  }
  if (f === 'portfolio/index.html') s = put(s, /<main>.*<\/main>/s, portfolioMain(s), 'portfolio');
  if (f === 'about/index.html') {
    s = swap(s, '</p><p>I’m the co-founder of', `</p><p>${id.person.intro}</p><p>I’m the co-founder of`, 'about intro');
    const line = `<section class="qp-text" id="timeline"><h2>Timeline</h2><dl class="qp-facts">${id.timeline.map(([w, t]) => `<div><dt>${w}</dt><dd>${t}</dd></div>`).join('')}</dl><p>See <a href="../photos/">photos of Abshan K</a> or <a href="../portfolio/">his projects</a>.</p></section>`;
    s = s.replace(/<section class="qp-text" id="timeline">.*?<\/section>/s, '');
    s = swap(s, '<section class="qp-faq"', `${line}<section class="qp-faq"`, 'about timeline');
    s = swap(s, '<div><dt>What is Chef HORECANA?</dt>', `<div><dt>${same[0]}</dt><dd>${same[1]}</dd></div><div><dt>What is Chef HORECANA?</dt>`, 'about question');
  }
  if (f === 'index.html') {
    const p = id.person;
    s = swap(s, '<h1>Abshan K builds businesses, and the technology behind them.</h1>', `<h1>${p.name}</h1><p class="qp-lead">${p.tagline}</p>`, 'home heading');
    s = swap(s, '</p><p>I’m the co-founder of', `</p><p>${p.intro}</p><p>I’m the co-founder of`, 'home intro');
    s = swap(s, 'alt="Abshan K, co-founder of Chef HORECANA and founder of CyberMound"', `alt="${p.portraitAlt}"`, 'home portrait');
    s = put(s, /<nav aria-label="Sections">.*?<\/nav>/s, `<nav aria-label="Sections">${homeMenu.map(([t, h]) => `<a href="${h}">${t}</a>`).join('')}</nav>`, 'home menu');
  }
  write(f, s);
}

// The homepage is drawn again by the app, so the same words go into its code.
{
  const f = read('index.html').match(/src="\.\/(build\/index-[^"]+\.js)"/)[1], p = id.person, t = (x) => '`' + x + '`';
  let s = read(f);
  const a = (txt, href) => `j.jsx(\`a\`,{href:${href},children:${t(txt)}})`;
  s = swap(s, 'j.jsx(`h1`,{children:`Abshan K builds businesses, and the technology behind them.`})', `j.jsx(\`h1\`,{children:${t(p.name)}}),j.jsx(\`p\`,{className:\`qp-lead\`,children:${t(p.tagline)}})`, 'app heading');
  s = swap(s, 'j.jsxs(`p`,{children:[Ce.about,', `j.jsx(\`p\`,{children:${t(p.intro)}}),j.jsxs(\`p\`,{children:[Ce.about,`, 'app intro');
  s = swap(s, 'alt:`Abshan K, co-founder of Chef HORECANA and founder of CyberMound`', `alt:${t(p.portraitAlt)}`, 'app portrait');
  const menu = homeMenu.map(([x, h]) => a(x, h[0] === '#' ? t(h) : '`${n}' + h.slice(2) + '`')).join(',');
  s = put(s, /("aria-label":`Sections`,children:\[).*?\]\}\)/s, `"aria-label":\`Sections\`,children:[${menu}]})`, 'app menu');
  const nav = `j.jsx(\`nav\`,{className:\`qp-site\`,"aria-label":\`All pages\`,children:j.jsxs(\`ul\`,{children:[${id.footerLinks.map(([x, h]) => `j.jsx(\`li\`,{children:${a(x, t(h))}})`).join(',')}]})})`;
  s = swap(s, 'ready to send.`})]})]})]})', `ready to send.\`})]}),${nav}]})]})`, 'app footer');
  write(f, s);
}

// The neon ride: an older page whose words had fallen behind the biography.
{
  let s = read('play/index.html');
  s = s.replaceAll('Game &amp; Web3 developer · Motion designer · Founder of CyberMound', 'Co-founder of Chef HORECANA · Founder of CyberMound').replace('Game &amp; Web3 developer · Motion designer', 'Entrepreneur and technology founder');
  write('play/index.html', s);
  s = read('play/play.js');
  s = s.replace('Game &amp; Web3 developer. Motion designer. Co-founder of CyberMound.', 'Entrepreneur. Co-founder of Chef HORECANA. Founder of CyberMound.')
    .replace('Then I co-founded <a href="https://cybermound.com/"', 'Then I founded <a href="https://cybermound.in/"').replace('url:"https://cybermound.com"', 'url:"https://cybermound.in"');
  write('play/play.js', s);
}

// Sitemap: the date a page's content last really changed (set in identity.json), and the portrait on the homepage.
{
  let s = read('sitemap.xml');
  for (const [p, day] of Object.entries(id.changed)) s = put(s, new RegExp(`<loc>${id.site}${p}</loc>(<lastmod>[^<]*</lastmod>)?`), `<loc>${id.site}${p}</loc><lastmod>${day}</lastmod>`, `sitemap ${p}`);
  const portrait = `<image:image><image:loc>${id.site}assets/branding/abshan-k.jpg</image:loc></image:image>`;
  if (!s.includes(portrait)) s = put(s, new RegExp(`(?<=<loc>${id.site}</loc><lastmod>[^<]*</lastmod>)`), portrait, 'sitemap portrait');
  write('sitemap.xml', s);
}

// llms.txt lists each page by its title and description.
{
  let s = read('llms.txt');
  for (const [f, p] of Object.entries(id.pages)) {
    const url = id.site + f.replace('index.html', ''), line = `- [${p.title}](${url}): ${p.description}`, re = new RegExp(`^- \\[[^\\]]*\\]\\(${url}\\): .*$`, 'm');
    if (re.test(s)) s = s.replace(re, () => line);
  }
  s = put(s, /^> .*$/m, `> ${id.person.intro}`, 'llms intro');
  write('llms.txt', s);
}
