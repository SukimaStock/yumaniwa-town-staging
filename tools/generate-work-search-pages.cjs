#!/usr/bin/env node
'use strict';

const fs = require('fs');
const {workIntro} = require('./work-intro.cjs');
const path = require('path');
const vm = require('vm');
const { readRegistry, assertPublication, assertProductionSnapshot } = require('./work-lifecycle.cjs');

const {readStandalonePages,validateStandaloneHtml}=require('./standalone-pages.cjs');

const {siteEnvironment}=require('./site-environment.cjs');

const DEFAULT_THEME = {
  theme:'#0a0a0a', bg:'#0a0a0a', fg:'#f4efe5', p:'#c9c1b4',
  playBg:'#f0b35d', playFg:'#25170b', border:'#5a554c',
  town:'#eee7dc', note:'#8f887e'
};
const THEMES = {
  orbit: {
    theme:'#080a10', bg:'#080a10', fg:'#f4f4f2', p:'#c7cbd3',
    playBg:'#eef1f5', playFg:'#11151d', border:'#59606d',
    town:'#eef1f5', note:'#8f96a3'
  },
  'diorama-calendar': { ...DEFAULT_THEME, theme:'#f7f5ef' },
  steamclock: {
    theme:'#100c0b', bg:'#100c0b', fg:'#f4efe5', p:'#c9c1b4',
    playBg:'#d59a51', playFg:'#24160d', border:'#5a514a',
    town:'#eee7dc', note:'#8f887e'
  }
};

function parseArgs(argv) {
  const out = { env:'', published:[], articles:[], promote:[], productionInstruction:'', mode:'' };
  for (let i=2;i<argv.length;i++) {
    const arg=argv[i];
    if (arg==='--env') out.env=argv[++i]||'';
    else if (arg==='--published') out.published=String(argv[++i]||'').split(',').map(v=>v.trim()).filter(Boolean);
    else if (arg==='--articles') out.articles=String(argv[++i]||'').split(',').map(v=>v.trim()).filter(Boolean);
    else if (arg==='--promote') out.promote=String(argv[++i]||'').split(',').map(v=>v.trim()).filter(Boolean);
    else if (arg==='--production-instruction') out.productionInstruction=argv[++i]||'';
    else if (arg==='--write') out.mode='write';
    else if (arg==='--check') out.mode='check';
    else throw new Error('unknown argument: '+arg);
  }
  if (!['staging','production'].includes(out.env)) throw new Error('--env staging|production is required');
  if (!out.published.length) throw new Error('--published <id,id,...> is required; never infer publication set from staging open works');
  if (!out.mode) throw new Error('choose one of --write or --check');
  return out;
}

function loadVar(file, names) {
  const context={window:{}};
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
  for (const name of names) {
    if (context[name]!==undefined) return JSON.parse(JSON.stringify(context[name]));
    if (context.window && context.window[name]!==undefined) return JSON.parse(JSON.stringify(context.window[name]));
  }
  throw new Error(file+' must define one of: '+names.join(', '));
}

function esc(v) {
  return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function jsonScript(v) { return JSON.stringify(v,null,2).replace(/</g,'\\u003c'); }

function heading(work, localeData, locale) {
  // Search/Share identity is distinct from the short label used inside the town.
  if (typeof localeData.heading === 'string' && localeData.heading.trim()) return localeData.heading.trim();
  if (locale==='ja') return work.menuTitle || work.frameTitle || work.title;
  return localeData.shareTitle.replace(/\s*\|\s*Yumaniwa Town\s*$/,'');
}

function buildPage(id, work, meta, locale, env, articles=[]) {
  const {base,robots}=siteEnvironment(env);
  const data=meta[locale];
  const ja=locale==='ja';
  const prefix=ja?'../..':'../../..';
  const canonical=ja ? base+'/w/'+id+'/' : base+'/en/w/'+id+'/';
  const jaUrl=base+'/w/'+id+'/';
  const enUrl=base+'/en/w/'+id+'/';
  const ogp=meta.ogp || {};
  const ogpFile=ogp.file || 'ogp.jpg';
  const ogpMime=ogp.mime || 'image/jpeg';
  const ogpWidth=Number(ogp.width || 1200);
  const ogpHeight=Number(ogp.height || 630);
  const ogpVersion=ogp.version === undefined ? 1 : ogp.version;
  const versionSuffix=ogpVersion === null || ogpVersion === '' ? '' : '?v='+encodeURIComponent(String(ogpVersion));
  const image=base+'/assets/works/'+id+'/'+ogpFile+versionSuffix;
  const relImage=prefix+'/assets/works/'+id+'/'+ogpFile+versionSuffix;
  const play=prefix+'/?work='+id;
  const town=prefix+'/';
  const langLink=ja ? '../../en/w/'+id+'/' : '../../../w/'+id+'/';
  const theme=THEMES[id]||DEFAULT_THEME;
  const h1=heading(work,data,locale);
  const schemaName=ja
    ? data.shareTitle.replace(/｜湯間庭町\s*$/,'')
    : data.shareTitle.replace(/\s*\|\s*Yumaniwa Town\s*$/,'');

  const schema={
    '@context':'https://schema.org',
    '@type':meta.schemaType,
    name:schemaName,
    creator:{'@type':'Person',name:'SukimaStock',url:'https://yumaniwa.town/' },
    url:canonical,
    image,
    description:data.metaDescription,
    inLanguage:ja?'ja':'en',
    genre:data.genres,
    keywords:data.terms,
    isPartOf:{
      '@type':'WebSite',
      name:ja?'湯間庭町':'Yumaniwa Town',
      url:base+'/'
    }
  };
  if (Array.isArray(meta.alternateNames) && meta.alternateNames.length) schema.alternateName=meta.alternateNames;
  if (meta.schemaType==='VideoGame') schema.gamePlatform='Web Browser';
  if (meta.schemaType==='SoftwareApplication') schema.operatingSystem='Web Browser';

  const siteName=ja?'湯間庭町':'Yumaniwa Town';
  const note=ja
    ? (id==='orbit' ? 'ORBIT — Silent Reboot / 湯間庭町の作品' : '湯間庭町にある作品のひとつです。')
    : 'A work in Yumaniwa Town.';

  const related=articles.filter(article=>(meta.articleIds || []).includes(article.id));
  const intro = workIntro({id, locale, h1, body:data.body, prefix, play, town, langLink, related, esc});
  const forwardArticles = env === 'production' && related.length > 0;
  const articleLinks=related.length ? '<p class="articles">'+(ja?'制作記事':'Japanese articles')+'： '+related.map(article=>'<a lang="ja" href="'+esc(prefix+'/'+article.url.replace(/^\.?\//,''))+'">'+esc(article.title)+'</a>').join(' / ')+'</p>' : '';

  // Keep previews offline. Direct-play links are counted by the destination town.
  const analytics = env === 'production' ? `
  <script>
    (function () {
      var loc = window.location;
      var path = "${ja ? '/' : '/en/'}w/${id}/";
      if (loc.origin !== "https://yumaniwa.town" || window.parent !== window ||
          (loc.pathname !== path && loc.pathname !== path + "index.html") ||
          new URLSearchParams(loc.search).get("open") === "1" ||
          window.plausible || !document.head) return;
      var tracker = window.plausible = function () {
        (tracker.q = tracker.q || []).push(arguments);
      };
      tracker.init = function (options) { tracker.o = options || {}; };
      tracker.init();
      var script = document.createElement("script");
      script.async = true;
      script.src = "https://plausible.io/js/pa-sYe-y0PqpZapFe6FJVlK2.js";
      document.head.appendChild(script);
    })();
  </script>` : '';

  return `<!doctype html>
<html lang="${ja?'ja':'en'}">
<head>
  <meta charset="utf-8">
  <meta name="author" content="SukimaStock">
<link rel="icon" type="image/png" sizes="32x32" href="${prefix}/assets/icons/yunowa-32.png">
<link rel="icon" type="image/png" sizes="96x96" href="${prefix}/assets/icons/yunowa-96.png">
<link rel="apple-touch-icon" sizes="180x180" href="${prefix}/apple-touch-icon.png">
  <meta name="viewport" content="width=device-width, initial-scale=1${intro?', viewport-fit=cover':''}">
  <meta name="theme-color" content="${intro ? intro.theme : theme.theme}">
  <meta name="description" content="${esc(data.metaDescription)}">
  <meta name="robots" content="${robots}">
  <link rel="canonical" href="${canonical}">
  <link rel="alternate" hreflang="ja" href="${jaUrl}">
  <link rel="alternate" hreflang="en" href="${enUrl}">
  <link rel="alternate" hreflang="x-default" href="${jaUrl}">
  <meta property="og:locale" content="${ja?'ja_JP':'en_US'}">
  <meta property="og:locale:alternate" content="${ja?'en_US':'ja_JP'}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${siteName}">
  <meta property="og:title" content="${esc(data.shareTitle)}">
  <meta property="og:description" content="${esc(data.shareDescription)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${image}">
  <meta property="og:image:secure_url" content="${image}">
  <meta property="og:image:type" content="${ogpMime}">
  <meta property="og:image:width" content="${ogpWidth}">
  <meta property="og:image:height" content="${ogpHeight}">
  <meta property="og:image:alt" content="${esc(data.imageAlt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(data.shareTitle)}">
  <meta name="twitter:description" content="${esc(data.shareDescription)}">
  <meta name="twitter:image" content="${image}">
  <meta name="twitter:image:alt" content="${esc(data.imageAlt)}">
  <title>${esc(data.pageTitle)}</title>
  <script type="application/ld+json">
${jsonScript(schema)}
  </script>
  ${intro ? intro.styles : `<style>
    :root{color-scheme:dark;--bg:${theme.bg};--fg:${theme.fg};--p:${theme.p};--play-bg:${theme.playBg};--play-fg:${theme.playFg};--border:${theme.border};--town:${theme.town};--note:${theme.note}}
    *{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Yu Gothic",sans-serif}.card{width:min(680px,100%);padding:24px}img{display:block;width:100%;height:auto;border-radius:16px}h1{margin:22px 0 10px;font-size:clamp(28px,7vw,42px);line-height:1.2}p{margin:0;color:var(--p);font-size:16px;line-height:1.8}.actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:24px}a{display:inline-block;padding:13px 18px;border-radius:999px;text-decoration:none;font-weight:700}.play{background:var(--play-bg);color:var(--play-fg)}.town{border:1px solid var(--border);color:var(--town)}.note{margin-top:18px;font-size:13px;color:var(--note)}.articles{margin-top:14px;font-size:13px}.articles a{padding:4px 0;border-radius:0;color:var(--town);font-weight:400;text-decoration:underline;text-underline-offset:3px}.language{margin-top:12px;font-size:13px}.language a{padding:0;color:var(--town);font-weight:600;text-decoration:underline;text-underline-offset:3px}
  </style>`}
  <script>
    (function () {
      var params=new URLSearchParams(window.location.search);
      var campaign=new URLSearchParams();
      ["utm_source","utm_medium","utm_campaign","utm_content","utm_term"].forEach(function(key){
        var value=params.get(key);
        if(value)campaign.set(key,value);
      });
      // Preserve the static hrefs for crawlers and script-free navigation.
      document.addEventListener("DOMContentLoaded", function () {
        if (!document.querySelectorAll) return;
        var links=document.querySelectorAll(".actions a, .language a${forwardArticles ? ', .articles a' : ''}");
        var town=new URL("${town}",window.location.href);
        for (var i=0;i<links.length;i++) {
          var target=new URL(links[i].getAttribute("href"),window.location.href);
${forwardArticles ? '          if(target.origin!==town.origin)continue;\n' : ''}          if(target.pathname===town.pathname)target.searchParams.set("lang","${locale}");
          campaign.forEach(function(value,key){target.searchParams.set(key,value);});
          links[i].setAttribute("href",target.href);
        }
      });
      if (params.get("open")!=="1") return;
      var target="${play}&lang=${locale}";
      if (campaign.toString()) target+="&"+campaign.toString();
      if (window.location.hash) target+=window.location.hash;
      window.location.replace(target);
    })();
  </script>${analytics}
</head>
${intro ? intro.markup : `<body>
  <main class="card">
    <img src="${relImage}" alt="${esc(data.imageAlt)}">
    <h1>${esc(h1)}</h1>
    <p>${esc(data.body)}</p>
${articleLinks ? '    '+articleLinks+'\n' : ''}    <div class="actions">
      <a class="play" href="${play}">${ja?'湯間庭町で開く':'Open in Yumaniwa Town'}</a>
      <a class="town" href="${town}">${ja?'湯間庭町へ':'Back to Yumaniwa Town'}</a>
    </div>
    <p class="note">${esc(note)}</p>
    <p class="language"><a href="${langLink}" hreflang="${ja?'en':'ja'}">${ja?'English':'日本語'}</a></p>
  </main>`}
</body>
</html>
`;
}

function buildSitemap(ids, standalone=[], articles=[], env='production') {
  const {base}=siteEnvironment(env);
  // noindex staging has no indexable URLs; omit the sitemap rather than emit an invalid empty urlset.
  if(env==='staging')return null;
  const lines=[
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    '  <url><loc>'+base+'/</loc></url>'
  ];
  for (const id of ids) {
    lines.push('  <url><loc>'+base+'/w/'+id+'/</loc></url>');
    lines.push('  <url><loc>'+base+'/en/w/'+id+'/</loc></url>');
  }
  for (const page of standalone) lines.push('  <url><loc>'+page.url+'</loc></url>');
  if(articles.length) {
    lines.push('  <url><loc>'+base+'/shinpo/</loc></url>');
    for(const article of articles)lines.push('  <url><loc>'+base+'/'+esc(article.url.replace(/^\.?\//,''))+'</loc></url>');
  }
  lines.push('</urlset>','');
  return lines.join('\n');
}

function ensureDir(file) { fs.mkdirSync(path.dirname(file),{recursive:true}); }

function compareOrWrite(file, expected, mode, mismatches) {
  if(expected===null) {
    if(fs.existsSync(file)) {
      if(mode==='write')fs.unlinkSync(file);else mismatches.push(path.relative(process.cwd(),file));
    }
    return;
  }
  if (mode==='write') {
    ensureDir(file);
    fs.writeFileSync(file,expected,'utf8');
    return;
  }
  if (!fs.existsSync(file) || fs.readFileSync(file,'utf8')!==expected) {
    mismatches.push(path.relative(process.cwd(),file));
  }
}

function main() {
  const args=parseArgs(process.argv);
  const root=process.cwd();
  const {articleCatalog}=require('./shinpo-migrate.cjs');
  const articles=fs.existsSync(path.join(root,'data/notes.js')) ? articleCatalog({env:args.env,publishedArticles:args.articles,root}) : [];
  const standalone=readStandalonePages(root);
  if(args.env==='production')for(const page of standalone)validateStandaloneHtml(root,page);
  if (args.env==='production') {
    const registry=readRegistry(root);
    assertPublication(registry,args.published,args.promote,args.productionInstruction);
    assertProductionSnapshot(root,registry,args.published);
    if (args.mode==='write' && !args.productionInstruction.trim()) throw new Error('production generation requires separate explicit user production instruction reference');
  }
  const works=loadVar(path.join(root,'data/works.js'),['WORKS']);
  const meta=loadVar(path.join(root,'data/work-search-meta.js'),['WORK_SEARCH_META']);
  const byId=new Map(works.map(work=>[work.id,work]));
  const seen=new Set();

  for (const id of args.published) {
    if (seen.has(id)) throw new Error('duplicate published id: '+id);
    seen.add(id);
    const work=byId.get(id);
    if (!work) throw new Error('published work missing from data/works.js: '+id);
    if (work.status!=='open') throw new Error('published work must be status=open: '+id);
    if (!meta[id] || !meta[id].ja || !meta[id].en) throw new Error('published work missing ja/en Search metadata: '+id);
  }

  const mismatches=[];
  for (const id of args.published) {
    const work=byId.get(id);
    compareOrWrite(path.join(root,'w',id,'index.html'),buildPage(id,work,meta[id],'ja',args.env,articles),args.mode,mismatches);
    compareOrWrite(path.join(root,'en','w',id,'index.html'),buildPage(id,work,meta[id],'en',args.env,articles),args.mode,mismatches);
  }
  compareOrWrite(path.join(root,'sitemap.xml'),buildSitemap(args.published,standalone,articles,args.env),args.mode,mismatches);

  if (args.mode==='check' && mismatches.length) {
    console.error('Generated Search/Share files are out of date:');
    mismatches.forEach(file=>console.error('- '+file));
    process.exit(1);
  }
  console.log((args.mode==='write'?'Generated':'Verified')+' Search/Share v2 for '+args.published.length+' works ('+args.env+').');
}

if (require.main===module) {
  try { main(); } catch (error) {
    console.error(error && error.stack ? error.stack : error);
    process.exit(1);
  }
}
module.exports={parseArgs,loadVar,buildPage,buildSitemap};
