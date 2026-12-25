'use strict';

// The numbers are the town's Patavision catalogue order. Only entries with
// approved artwork use this layout. Text always comes from work-search-meta.
const art = {
  'oden': { number: 1, background: '#e4e0d7', scenes: ["dish.webp"], lines: [19, 17],
    ja: '大根とたまご、結び昆布とちくわ、こんにゃくとはんぺんを盛った三つの小皿。', en: 'Three small plates of oden ingredients shaped like puzzle pieces.' },
  'ambertime': { number: 2, background: '#172124', scenes: ["distillation.png", "bottling.png", "handover.png"], lines: [15, 17, 18],
    ja: '蒸留機、瓶詰め台、そして蒸留所の前に立つ先代と後継者。', en: 'A still, a bottling bench and two generations at the distillery.' },
  'dotweather': { number: 3, background: '#070a17', scenes: ["hero.webp"], lines: [14, 9, 16, 16, 13, 13],
    ja: '朝の海辺、夕暮れの住宅街、夜のビル街のドット絵。', en: 'Morning at the shore, evening over the rooftops and a city at night.' },
  'by-the-way': { number: 4, background: '#526159', scenes: ["lane-play.png", "pulse-play.png", "flick-play.png"], lines: [15, 18],
    ja: '二車線の道、ビラを貼った電柱、月に向かう光。', en: 'A two-lane road, flyers on utility poles and a flight to the moon.' },
  'pumpoko': { number: 5, background: '#faf1dc', scenes: ["hero.png"], lines: [16, 12, 15, 14, 20],
    ja: 'カボチャとルタバガ。起伏のある地面と最初の穴。', en: 'A pumpkin and a rutabaga on opposite sides of the first gap.' },
  'orbit': { number: 6, background: '#080a10', scenes: ["hero.webp"], lines: [14, 18, 12, 12, 20],
    ja: '緑の惑星の近くを漂う小さな宇宙船。', en: 'A small spacecraft drifting near a green planet.' },
  'diorama-calendar': { number: 7, background: '#f7f5ef', scenes: ["hero.webp"], lines: [13, 15, 16, 20],
    ja: '春、夏、冬。カレンダーの奥に広がる部屋と窓辺。', en: 'Spring, summer and winter scenes behind the calendar.' },
  'coffee-factory': { number: 8, background: '#f2e9da', scenes: ["hero.webp"], lines: [12, 17, 13, 19, 15, 11],
    ja: '小人たちがケトルを運び、コーヒーを淹れ、一杯を仕上げるまで。', en: 'Tiny workers prepare, brew and serve a cup of coffee.' },
  'rojiura-masala': { number: 9, background: '#1e1613', scenes: ["hero.png"], lines: [16, 14, 12, 15, 18],
    ja: 'カレー屋、夜の路地を走る配達員と猫、届け先の赤いピン。', en: 'A curry shop, a courier passing a cat, and a red delivery marker.' },
  'steamclock': { number: 10, background: '#100c0b', scenes: ["hero.webp"], lines: [17, 14, 13, 17, 9],
    ja: '真鍮の歯車とローマ数字の文字盤、右に圧力計。', en: 'A clock face with brass gears and a pressure gauge.' },
  'junkissa-dive': { number: 11, background: '#0d1c1d', scenes: ["hero.png"], lines: [17, 16, 11, 13, 16],
    ja: '苺のショートケーキ、クリームソーダ、コーヒー。', en: 'Strawberry shortcake, a soda float and a cup of coffee.' },
  'midnight-cola': { number: 12, background: '#18100c', scenes: ["hero.png"], lines: [19, 12, 15, 16, 14],
    ja: 'ハーブ、生姜、レモンピール。異なるラベルのクラフトコーラ。', en: 'Three bottles of craft cola with different labels.' },
  'yakitori-wars': { number: 13, background: '#0f0b0a', scenes: ["hero.png"], lines: [17, 11, 18, 16, 13],
    ja: '生から焼き頃、焦げるまで。三つの焼き台と串。', en: 'Skewers on three grills, from raw to ready to overdone.' }
};

const globe = '<svg aria-hidden="true" viewBox="0 0 14 14"><path d="M5 0h4v1h2v1h1v1h1v2h1v4h-1v2h-1v1h-1v1H9v1H5v-1H3v-1H2v-1H1V9H0V5h1V3h1V2h1V1h2zm0 2H3v1H2v3h2V4h1zm1 0v2H5v2h4V4H8V2zm3 0v2h1v2h2V3h-1V2zM2 7v3h1v1h2V9H4V7zm3 0v2h1v3h2V9h1V7zm5 0v2H9v2h2v-1h1V7Z" fill-rule="evenodd"/></svg>';
const book = '<svg aria-hidden="true" viewBox="0 0 16 16"><path fill-rule="evenodd" d="M1 2h6v1h2V2h6v12H9v1H7v-1H1zM2 3v10h5V4H6V3zM9 4v9h5V3h-4v1z"/></svg>';

function paragraph(body, sizes, esc) {
  const chars = Array.from(body);
  if (!sizes || sizes.reduce((a,b) => a+b, 0) !== chars.length) return esc(body);
  return sizes.map((n,i) => '<span class="line'+(i+1)+'">'+esc(chars.splice(0,n).join(''))+'</span>').join('');
}

function workIntro({id, locale, h1, body, prefix, play, town, langLink, related, esc}) {
  if (!Object.hasOwn(art,id)) return null;
  const spec = art[id];
  const ja = locale === 'ja';
  const root = prefix+'/assets/work-intro/b4';
  const folder = root+'/'+id;
  const night = [1,5,7,8].includes(spec.number) ? '' : '-night';
  const extended = ![1,2,4].includes(spec.number);
  const textTitle = ['diorama-calendar','coffee-factory'].includes(id);
  const logo = !ja && id === 'rojiura-masala' ? 'logo-en.png' : 'logo.png';
  const image = (src, cls='') => `<img src="${src}" class="${cls}" alt="" draggable="false">`;
  const title = `<div class="heading${textTitle?' word':''}"><h1>${esc(h1)}</h1>${
    textTitle ? '' : image(folder+'/'+logo, spec.scenes.length>1?'pix':'')
  }</div>`;
  const scenes = spec.scenes.map(file => spec.scenes.length>1
    ? '<span class="cell">'+image(folder+'/'+file,'pix')+'</span>'
    : image(folder+'/'+file,extended?'hero':'dishes')).join('');
  const symbol = image(folder+(id==='ambertime'?'/icon.svg':'/icon.png'),
    id==='oden' ? 'lantern' : extended && ![3,9,13].includes(spec.number) ? 'object' : '');
  const bevel = '<i class="ground"></i><i class="cap"></i>';
  const button = (jp,en) => `<span class="keytext ${locale}">${ja ? jp : en+' <span>Yumaniwa Town</span>'}</span>`;
  const other = ja ? 'en' : 'ja';
  const articles = related.length ? `
      <details class="articles">
        <summary class="read"${ja?'':' aria-label="Articles · JP, Japanese articles ('+related.length+')"'}>${book}${ja?'制作記事':'Articles · JP'}<i>${related.length}</i></summary>
        ${related.map(a => '<a lang="ja" href="'+esc(prefix+'/'+a.url.replace(/^\.?\//,''))+'">'+esc(a.title)+'</a>').join('\n        ')}
      </details>` : '';

  return {
    theme: spec.background,
    styles: `<link rel="stylesheet" href="${root}/intro.css">`,
    markup: `<body class="page${extended?' extended':''}" data-work="${spec.number-1}" data-id="${id}">
  <main>
    <div class="stage">
      <div class="workart">
        ${title}
        <figure role="img" aria-label="${esc(spec[locale])}">${scenes}</figure>
      </div>
      <p class="copy ${locale}">${paragraph(body,ja && spec.lines,esc)}</p>
      <div class="wayfinding actions">
        <div class="keys pix">
          <a class="play start" href="${play}">${bevel}${symbol}${button('湯間庭町で開く','Open in')}</a>
          <a class="town" href="${town}">${bevel}${image(root+'/crest-station.png','stop')}${button('湯間庭町へ','Back to')}</a>
        </div>
      </div>
    </div>
    <header class="mast language">
      <a class="eng" href="${langLink}" hreflang="${other}" lang="${other}">${globe}${ja?'English':'日本語'}</a>
      <a class="brand pix" href="${town}" aria-label="${ja?'湯間庭町へ':'Yumaniwa Town'}">${image(root+'/seal'+night+'.png')}${image(root+'/words'+night+'.png')}</a>
    </header>
    <footer class="base">${articles}
      <span class="num"><span class="prefix">YUMANIWA &nbsp; </span>No. ${String(spec.number).padStart(3,'0')}</span>
    </footer>
  </main>`
  };
}

module.exports = {workIntro};
