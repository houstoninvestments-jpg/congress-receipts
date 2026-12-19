import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Receipt } from "../types.js";
import { config } from "../lib/config.js";
import { loadLedger, published } from "../lib/ledger.js";
import { path, today } from "../lib/util.js";
import { longDate } from "../receipt/facts.js";
import { scoreboard } from "../receipt/scoreboard.js";
import { CSS, boardBlock, esc, generalPaidLink, page, receiptCard, receiptPage } from "./templates.js";
import { privacyPage, termsPage } from "./legal.js";

const pad3 = (n: number) => String(n).padStart(3, "0");

function out(dir: string, rel: string, content: string) {
  const f = join(dir, rel);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, content);
}

const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0B0B0C"/><path d="M18 10h28v44l-5-4-5 4-4-4-4 4-5-4-5 4z" fill="#F7F4EC"/><rect x="23" y="20" width="18" height="4" fill="#111"/><rect x="23" y="29" width="18" height="4" fill="#111"/><rect x="23" y="38" width="11" height="4" fill="#FFC531"/></svg>`;

const listItem = (r: Receipt, root: string) =>
  `<a href="${root}receipt/${r.slug}/"><b>Receipt No. ${pad3(r.number)}</b>: ${esc(`${r.facts.memberTitle} ${r.facts.memberName}`)} (${r.facts.partyLetter}-${esc(r.facts.state)}) bought ${esc(r.facts.ticker)}<small>${esc(longDate(r.date))}${r.facts.stamp ? ` · ${esc(r.facts.stamp)}` : ""}</small></a>`;

function homePage(eps: Receipt[]) {
  const c = config();
  const last = eps.at(-1);
  const year = Number(today(c.cadence.timezone).slice(0, 4));
  const nl = c.newsletter;
  const body = `
<h1>${esc(c.channel.tagline)}</h1>
<p class="lede">Each day: one trade a member of Congress reported, the receipt, and what the stock did next to the S&amp;P 500. Facts and numbers only.</p>
${
  last
    ? `<h2>Today's receipt</h2>
<p><b>${esc(last.script.title)}</b></p>
${last.facts.stamp ? `<span class="stamp">${esc(last.facts.stamp)}</span>` : ""}
${receiptCard(last)}
<p class="lede">${esc(last.script.resultSay)}</p>
<a class="btn" href="receipt/${last.slug}/">See the filing and the math</a>`
    : `<div class="card"><p><b>The first receipt lands soon.</b></p><p>Every receipt comes straight from a filing with the U.S. House Clerk. Each one links to the filing itself.</p></div>`
}
<h2>Scoreboard</h2>
${boardBlock(scoreboard(eps, year))}
${eps.length > 1 ? `<h2>Recent receipts</h2><div class="list">${[...eps].reverse().slice(1, 8).map((e) => listItem(e, "")).join("\n")}</div><p><a href="receipts/">See every receipt</a></p>` : ""}

<section id="newsletter"${nl.enabled && nl.formAction ? "" : " hidden"}>
<h2>${esc(nl.name)}</h2>
<p>${esc(nl.blurb)}</p>
<form method="post" action="${esc(nl.formAction)}">
<input type="email" name="email" placeholder="you@example.com" autocomplete="email" required aria-label="Email address">
<button class="btn" type="submit" style="width:100%;background:transparent;color:inherit;font:inherit;font-weight:800">Send me the weekly receipts</button>
</form>
</section>

<section id="paid-link">
${generalPaidLink("home")}
</section>`;
  return page({ title: `${c.channel.name}: stock trades by members of Congress, from the filings`, description: c.channel.tagline, body, root: "", canonical: `${c.site.baseUrl}/` });
}

function receiptsPage(eps: Receipt[]) {
  const body = `<h1>Every receipt</h1>
${eps.length ? `<div class="list">${[...eps].reverse().map((e) => listItem(e, "../")).join("\n")}</div>` : "<p>The first receipt lands soon.</p>"}`;
  return page({ title: "Every receipt | Congress Receipts", description: "Every stock trade we have covered, newest first, each linked to its filing.", body, root: "../", canonical: `${config().site.baseUrl}/receipts/` });
}

function boardPage(eps: Receipt[]) {
  const c = config();
  const year = Number(today(c.cadence.timezone).slice(0, 4));
  const body = `<h1>Scoreboard ${year}</h1>${boardBlock(scoreboard(eps, year))}
<p>"Average vs S&amp;P 500" is the stock's price change minus the S&amp;P 500's price change over the same days, averaged over that party's receipts. It covers only the trades we showed, not every trade members made.</p>
${generalPaidLink("scoreboard")}`;
  return page({ title: `Scoreboard ${year} | Congress Receipts`, description: "Democrats and Republicans side by side, from the receipts we posted this year.", body, root: "../", canonical: `${c.site.baseUrl}/scoreboard/` });
}

function howPage() {
  const body = `<h1>How we do it</h1>
<h2>Where trades come from</h2>
<p>Members of the House must report stock trades in a "periodic transaction report". The House Clerk posts these for free. We read the Clerk's yearly list, open each new report, and read its rows.</p>
<p>Scanned paper reports, and any row we can't read cleanly, are skipped. We never guess.</p>
<h2>How we pick one</h2>
<p>We look at purchases of listed stocks, at least two weeks old, so there is a result to show. Bigger filed amounts and newer filings come first. We don't look at party to pick a trade.</p>
<p>One rule uses party: over any 7 days, Democrat and Republican receipts stay within one of each other. If a pick would break that, we take the next trade instead.</p>
<h2>The numbers</h2>
<p>The amount is the range on the filing. The stock's change runs from its first close on or after the trade date to the latest close. The S&amp;P 500 is measured over the exact same days, using SPY. Every receipt page shows the math.</p>
<p>A report is due no later than 45 days after the trade (the STOCK Act). Days late = filed date − trade date − 45.</p>
<h2>Checks</h2>
<p>Code checks every number against the filing and the prices. Then two separate AI reviews check it again. If any check is unsure, we skip that trade.</p>
<h2>Senate</h2>
<p>For now we cover the House only. The Senate's site asks each visitor to accept terms before searching, so we don't collect from it automatically.</p>`;
  return page({ title: "How we do it | Congress Receipts", description: "Where the trades come from, how we pick one, and how the math works.", body, root: "../", canonical: `${config().site.baseUrl}/how/` });
}

export async function buildSite(opts: { dryRun?: boolean; dir?: string } = {}) {
  const dir = opts.dir ?? path("site/dist");
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, "assets"), { recursive: true });
  const ledger = loadLedger();
  // Public site: published receipts only. Test renders never appear on it.
  const eps = opts.dryRun ? ledger.receipts : published(ledger);
  const c = config();
  const pages: string[] = [];
  const add = (rel: string, html: string) => {
    out(dir, rel, html);
    pages.push(rel);
  };
  out(dir, "assets/site.css", CSS);
  copyFileSync(path("node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"), join(dir, "assets/inter.woff2"));
  out(dir, "favicon.svg", FAVICON);
  add("index.html", withHomepageDesign(dir, homePage(eps)));
  add("receipts/index.html", receiptsPage(eps));
  add("scoreboard/index.html", boardPage(eps));
  add("how/index.html", howPage());
  add("privacy/index.html", privacyPage(c, "../"));
  add("terms/index.html", termsPage(c, "../"));
  for (const r of eps) add(`receipt/${r.slug}/index.html`, receiptPage(r, "../../", r.youtubeId ? `https://www.youtube.com/shorts/${r.youtubeId}` : undefined));
  add("404.html", page({ title: "Not found | Congress Receipts", description: "Page not found.", body: `<h1>Not found</h1><p><a href="/">Go to today's receipt</a></p>`, root: "/" }));
  copyFileSync(path("src/site/social-v1.png"), join(dir, "social-v1.png"));
  const base = c.site.baseUrl.replace(/\/+$/, "");
  const urls = pages
    .filter((rel) => rel.endsWith("index.html"))
    .map((rel) => new URL(rel.replace(/index\.html$/, ""), base + "/").href);
  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((url) => `  <url><loc>${esc(url)}</loc></url>`),
    "</urlset>",
    "",
  ].join("\n");
  out(dir, "sitemap.xml", sitemap);
  out(dir, "robots.txt", `User-agent: *\nAllow: /\nDisallow: /auth/\n\nSitemap: ${base}/sitemap.xml\n`);
  out(dir, ".nojekyll", "");
  return { dir, pages };
}

// Keep the homepage design in daily builds. Episode data and links come from the regular page builder.
function withHomepageDesign(dir: string, html: string) {
  out(dir, "atelier-v1/site.css", String.raw`@media screen{body[data-craft="56"]{--tone:#f9f4df;--color:#f5bc42;--page:#111b28;--other:#678ea2;--room:calc(100svh - 100px);overflow-x:clip;background:var(--page);color:var(--tone)}body[data-craft="56"] .jump{display:inline-flex;align-items:center;justify-content:center;text-decoration:none;min-height:49px;line-height:1.3;padding:14px 22px;font:600 16px system-ui;color:var(--page);background:var(--tone);border-radius:2px;letter-spacing:0;text-transform:none;transition:box-shadow .2s,translate .2s}body[data-craft="56"] .jump:hover{color:var(--page);box-shadow:5px 5px var(--color);translate:-2px -2px}body[data-craft="56"] .book-art{display:block;width:100%;max-width:100%;height:auto;overflow:visible;pointer-events:none}body[data-craft="56"] :target{scroll-margin-top:94px}body[data-craft="56"] .receipt{min-height:min(var(--room),990px);box-sizing:border-box;align-items:center;align-content:center;padding-block:3.2svh}body[data-craft="56"] h1{font-size:clamp(43px,min(5.4vw,10svh),92px);max-width:16ch;text-wrap:balance;line-height:1.02;letter-spacing:-.055em;word-spacing:.05em;margin-block:16px;color:var(--tone)}body[data-craft="56"] h1 i{font-family:Georgia,serif;font-weight:400}body[data-craft="56"] .book-art{max-width:350px;max-height:17svh;margin:18px 0}body[data-craft="56"] .lede,body[data-craft="56"] .answer{font-size:clamp(16px,1.3vw,20px);line-height:1.5;max-width:52ch}body[data-craft="56"] main{width:min(1040px,92vw);max-width:none;margin:auto}body[data-craft="56"] main>h1{font-size:clamp(50px,6.1vw,88px);max-width:17ch;padding-top:5vh}body[data-craft="56"] main>h1 i{color:var(--color)}body[data-craft="56"] main>.book-art{float:right;width:30%;max-height:22svh;margin:0 0 15px 4vw}body[data-craft="56"] main>.lede{max-width:48ch}body[data-craft="56"] main>h2{clear:both}body[data-craft="56"] .receipt{min-height:0;padding:5%;rotate:-.5deg;box-shadow:6px 8px #d19227}body[data-craft="56"] .receipt,body[data-craft="56"] .board{max-width:730px;margin-inline:auto}@media(max-width:870px){body[data-craft="56"] .receipt{min-height:0;padding-block:24px;grid-template-columns:1fr}body[data-craft="56"] main h1,body[data-craft="56"] .hero h1,body[data-craft="56"] .hero .long,body[data-craft="56"] .herotext h1{font-size:clamp(39px,11vw,68px);max-width:100%}body[data-craft="56"] .hero .book-art,body[data-craft="56"] .head .book-art,body[data-craft="56"] main>.book-art{position:static;max-height:17svh;width:85%;max-width:340px;float:none;margin:18px auto}body[data-craft="56"] .hero .kpis{margin:20px 0}body[data-craft="56"] .hero .hero-perspective{rotate:0deg}body[data-craft="56"] .round{display:flex;flex-direction:column;gap:14px;min-height:0;margin:0;padding-block:15px}body[data-craft="56"] .round .tagline{font-size:23px;margin:6px auto;text-align:center}body[data-craft="56"] .round .phone{max-width:93vw}}}@media screen{body[data-craft] a:focus-visible,body[data-craft] button:focus-visible{outline:3px solid #3298f8;outline-offset:4px}body[data-craft] a,body[data-craft] button{transition:color .2s,background-color .2s,box-shadow .2s}body[data-craft] .signature{overflow:visible}body[data-craft] :where(input,select,button){max-width:100%}}@media(prefers-reduced-motion:reduce){body[data-craft] *,body[data-craft] *::before,body[data-craft] *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}@media print{.launch .jump,.book-art,.launch .sdeck,.launch .slabel{display:none!important}}@media screen and (min-width:901px){body[data-craft="56"] .filing{min-height:calc(100svh - 75px);display:grid;align-content:center;grid-template-columns:1.5fr 1fr;gap:20px 5vw}body[data-craft="56"] .filing h1{font-size:min(6.2vw,12svh);margin:0}body[data-craft="56"] .filing h1 i{display:block}body[data-craft="56"] .filing .book-art{grid-row:1/3;grid-column:2;width:100%;max-height:42svh;align-self:center}body[data-craft="56"] .filing .lede{grid-column:1;margin:0}}`);
  out(dir, "atelier-v1/ui.js", String.raw`(()=>{const box=document.querySelector(".receipt");if(!box)return;
 function fit(){const y=Math.round(box.getBoundingClientRect().top+scrollY);if(y<300)document.body.style.setProperty('--room','calc(100svh - '+y+'px)')}
 fit();addEventListener('resize',fit,{passive:true});document.fonts?.ready.then(fit);
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const ease='cubic-bezier(.16,1,.3,1)';
 const art=box.querySelector('.signature');
 if(art){const parts=[...art.children];if(parts.length<80)parts.forEach((el,k)=>el.animate([{opacity:.1,transform:'translateY(9px)'},{opacity:1}],{duration:550,delay:Math.min(24,500/parts.length)*k,fill:'backwards',easing:ease}));else art.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0)'}],{duration:960,easing:ease})}
 box.querySelector('h1')?.animate([{opacity:.4,transform:'translateY(10px)'},{}],{duration:530,easing:ease});
 const samples=box.querySelectorAll('aside,figure,.dossier,.v3-mapw,.ticket,.book-art,.meter,.tally,.kpis');
 samples.forEach(el=>el.animate([{opacity:.35,translate:'0 15px'},{opacity:1,translate:'0 0'}],{duration:780,easing:ease}));
 document.querySelectorAll('a.jump').forEach(a=>a.addEventListener('click',()=>{const dest=document.getElementById(a.hash.slice(1));if(!dest)return;dest.setAttribute('tabindex','-1');dest.focus({preventScroll:true})}));
})();`);
  const assets = '<link rel="stylesheet" href="/atelier-v1/site.css"><script defer src="/atelier-v1/ui.js"></script>';
  return html
    .replace("</head>", assets + "</head>")
    .replace("<body>", '<body data-craft="56">')
    .replace(/<h1>[^<]*<\/h1>/, `<div class="filing"><h1>Congress trades. <i>Follow the filing.</i></h1><svg aria-hidden="true" class="book-art" viewBox="0 0 560 320" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M30 47Q86 15 144 47T258 47T372 47T486 47" stroke="var(--color)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path d="M63 96v132" stroke="var(--tone)" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/><path d="M54 88h18M54 237h18" stroke="var(--tone)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M95 96v132" stroke="var(--tone)" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/><path d="M86 88h18M86 237h18" stroke="var(--tone)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M127 96v132" stroke="var(--tone)" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/><path d="M118 88h18M118 237h18" stroke="var(--tone)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M159 96v132" stroke="var(--tone)" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/><path d="M150 88h18M150 237h18" stroke="var(--tone)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M191 96v132" stroke="var(--tone)" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/><path d="M182 88h18M182 237h18" stroke="var(--tone)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M223 96v132" stroke="var(--tone)" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/><path d="M214 88h18M214 237h18" stroke="var(--tone)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M255 96v132" stroke="var(--tone)" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/><path d="M246 88h18M246 237h18" stroke="var(--tone)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M287 96v132" stroke="var(--tone)" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/><path d="M278 88h18M278 237h18" stroke="var(--tone)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M319 96v132" stroke="var(--tone)" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/><path d="M310 88h18M310 237h18" stroke="var(--tone)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M351 96v132" stroke="var(--tone)" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/><path d="M342 88h18M342 237h18" stroke="var(--tone)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M383 96v132" stroke="var(--tone)" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/><path d="M374 88h18M374 237h18" stroke="var(--tone)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M415 96v132" stroke="var(--tone)" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/><path d="M406 88h18M406 237h18" stroke="var(--tone)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M447 96v132" stroke="var(--tone)" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/><path d="M438 88h18M438 237h18" stroke="var(--tone)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M479 96v132" stroke="var(--tone)" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/><path d="M470 88h18M470 237h18" stroke="var(--tone)" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path d="M21 78L273 5L526 78Z" fill="var(--tone)"/><rect x="30" y="247" width="491" height="12" rx="0" fill="var(--tone)"/><rect x="14" y="272" width="525" height="13" rx="0" fill="var(--tone)"/><circle cx="273" cy="49" r="15" fill="var(--page)"/></svg>`)
    .replace(/(<p class="lede">[^<]*<\/p>\s*)/, "$1</div>");
}
