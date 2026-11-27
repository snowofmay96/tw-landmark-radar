import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data.json');
const gUrl = (q) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=zh-TW&gl=TW&ceid=TW:zh-Hant`;

const FEEDS = [
  { name: 'Google News・軌道建設', cat: '軌道交通', url: gUrl('("捷運" OR "機捷" OR "高鐵延伸" OR "鐵路地下化") ("核定" OR "送審" OR "試運轉" OR "動工" OR "通車" OR "設計曝光" OR "站名") -交維 -改道 -停水 when:3d') },
  { name: 'Google News・公辦都更與聯開', cat: '公辦都更與地標', url: gUrl('("公辦都更" OR "捷運聯開" OR "BOT" OR "新地標") ("簽約" OR "決標" OR "動工" OR "招商" OR "完工") -流標 -廢標 when:3d') },
  { name: 'Google News・新百貨商場', cat: '新百貨商場', url: gUrl('("LaLaport" OR "三井" OR "漢神" OR "新光三越" OR "微風" OR "環球購物中心" OR "大巨蛋商場" OR "新百貨") ("開幕" OR "進駐" OR "完工" OR "動工" OR "試營運") when:4d') },
  { name: 'Google News・國際飯店 Pipeline', cat: '國際飯店 Pipeline', url: gUrl('("凱悅" OR "萬豪" OR "洲際" OR "希爾頓" OR "四季酒店" OR "柏悅" OR "安達仕" OR "嘉寓" OR "艾美") ("台灣" OR "台北" OR "台中" OR "高雄" OR "台南" OR "開幕" OR "進駐") when:7d') },
  { name: 'Google News・公部門官方發布', cat: '軌道交通', url: gUrl('(site:gov.tw OR site:hurc.org.tw) ("捷運" OR "都更" OR "鐵道局" OR "體育園區" OR "轉運站") when:5d') },
  { name: '購物中心情報站 RSS', cat: '新百貨商場', url: 'https://sc2100.com/feed/' }
];

const NOISE = ['交維', '改道', '停水', '停電', '路平', '銑鋪', '徵才', '流標', '廢標', '車禍', '酒駕', '火警', '詐騙', '特賣會', '週年慶滿千送百', '買一送一'];
const decode = (s = '') => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const norm = (t) => t.replace(/\s*[-|｜–—]\s*[^-|｜–—]{2,20}$/, '').replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '').toLowerCase();
const sim = (a, b) => {
  const sa = new Set(), sb = new Set();
  for (let i = 0; i < a.length - 1; i++) sa.add(a.slice(i, i + 2));
  for (let i = 0; i < b.length - 1; i++) sb.add(b.slice(i, i + 2));
  if (!sa.size || !sb.size) return 0;
  let inter = 0; for (const g of sa) if (sb.has(g)) inter++;
  return inter / (sa.size + sb.size - inter);
};
const regionOf = (t) => /高雄|左營|鳳山|楠梓|鳥松|小港|橋頭|岡山|亞灣|澄清湖|旗山|美濃/.test(t) ? '高雄'
  : /台南|臺南|南科|沙崙|安平|永康/.test(t) ? '台南' : /台中|臺中|七期|烏日|沙鹿|水湳|西屯/.test(t) ? '台中'
  : /桃園|中壢|青埔|龜山|蘆竹|大園|藝文特區|第三航廈/.test(t) ? '桃園'
  : /台北|臺北|新北|雙北|板橋|新店|淡水|士林|大直|南港|信義|大安|松山|三重|蘆洲|汐止|三鶯/.test(t) ? '雙北' : '全台';
const catOf = (t, fb) => /凱悅|萬豪|洲際|希爾頓|四季酒店|柏悅|安達仕|嘉寓|艾美|飯店|酒店/.test(t) ? '國際飯店 Pipeline'
  : /LaLaport|三井|百貨|購物中心|商場|Outlet|微風|漢神|新光三越|SOGO|環球購物|京站/.test(t) ? '新百貨商場'
  : /捷運|機捷|輕軌|高鐵|台鐵|臺鐵|鐵路|車站|環狀線|紫線|黃線|綠線|藍線|轉運站/.test(t) ? '軌道交通'
  : /都更|聯開|BOT|體育園區|大巨蛋|大樓|雙塔|地標|美術館|圖書館/.test(t) ? '公辦都更與地標' : fb;
const gradeOf = (t) => /開幕|試營運|試運轉|通車|3D|模擬圖|首度曝光|全台首座|搶先看|凱悅|萬豪|洲際|希爾頓|LaLaport|第三航廈/.test(t) ? 'S'
  : /簽約|動工|核定|送審|決標|招商|進駐|聯開|站名|改建|延伸|都審|完工/.test(t) ? 'A' : 'B';
const milestoneOf = (t) => {
  const m = t.match(/(202[6-9]|203[0-5])\s*年?(?:底|初|中|上半|下半|第[一二三四]季|Q[1-4])?(?:完工|通車|開幕|啟用|試營運|動工)?/);
  if (m) return `時程關注：${m[0]}`;
  return /試營運|試運轉/.test(t) ? '試營運／試運轉階段' : /開幕|啟用|通車/.test(t) ? '開幕／通車最新進展'
    : /動工|開工/.test(t) ? '正式動工推進' : /簽約|決標/.test(t) ? '招商簽約／決標里程碑'
    : /核定|送審|都審/.test(t) ? '審查核定最新進度' : '每日即時追蹤情報';
};
const twDate = (d) => {
  const dt = d && !Number.isNaN(new Date(d).getTime()) ? new Date(d) : new Date();
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(dt);
};
const twIsoNow = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
}).format(new Date()).replace(' ', 'T') + '+08:00';

function parseRss(xml) {
  const out = []; let m; const rx = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  while ((m = rx.exec(xml)) !== null) {
    const get = (tag) => { const r = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i').exec(m[1]); return r ? decode(r[1]) : ''; };
    const title = get('title'), link = get('link');
    if (title && link) out.push({ title, link, pubDate: get('pubDate'), description: get('description'), sourceTag: get('source') });
  }
  return out;
}

async function fetchFeed(f) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 15000);
  try {
    const r = await fetch(f.url, { signal: c.signal, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TWLandmarkRadarBot/1.0)' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return parseRss(await r.text()).map((x) => ({ ...x, feedName: f.name, defCat: f.cat }));
  } catch (e) { console.warn('[WARN]', f.name, e.message); return []; }
  finally { clearTimeout(t); }
}

async function main() {
  const existing = JSON.parse(await fs.readFile(DATA_PATH, 'utf-8'));
  const baseline = (existing.items || []).filter((x) => !x.isLive);
  const raw = (await Promise.all(FEEDS.map(fetchFeed))).flat();
  const deduped = [];
  for (const item of raw) {
    const title = item.title.replace(/\s*[-|｜–—]\s*[^-|｜–—]{2,20}$/, '').trim();
    const txt = `${title} ${item.description}`;
    if (!title || title.length < 8 || NOISE.some((k) => txt.includes(k))) continue;
    const n = norm(title);
    const dup = deduped.find((d) => d._n === n || sim(d._n, n) >= 0.58);
    if (dup) { if (!dup.secondaryUrl && item.link !== dup.sourceUrl) { dup.secondaryUrl = item.link; dup.secondaryLabel = `延伸閱讀：${item.sourceTag || item.feedName}`; } continue; }
    const region = regionOf(txt), category = catOf(txt, item.defCat), grade = gradeOf(txt);
    const src = item.sourceTag || item.feedName, hasRenders = /3D|模擬圖|曝光|開幕|設計|外觀|搶先看/.test(txt);
    deduped.push({
      _n: n, id: 'live-' + Buffer.from(n.slice(0, 32)).toString('base64url').slice(0, 16) + '-' + twDate(item.pubDate),
      grade, category, region, date: twDate(item.pubDate), milestone: milestoneOf(txt), title, isLive: true, hasRenders,
      summary: item.description.length > 20 ? item.description.slice(0, 120) + (item.description.length > 120 ? '…' : '') : `來源「${src}」最新發布之${region}${category}動態，點擊直達原文查核。`,
      seoTitle: `${region}最新焦點！${title.slice(0, 32)}${title.length > 32 ? '…' : ''}｜地點、進度與亮點一次看`,
      renderNote: hasRenders ? '原文高機率含模擬圖或現場進度圖' : '文字進度情報（建議搭配官方圖庫）',
      sourceName: src, sourceUrl: item.link, sourceLabel: `直達：${src} 原文報導`, secondaryLabel: '', secondaryUrl: '',
      highlights: [`核心事件焦點：${title}`, `區域串連效益：對${region}周邊生活圈與商圈影響`, '最新工程／開幕時程與官方設計圖亮點', `延伸內鏈：串連站內既有${region}${category}相關專題`],
      faqs: [
        { q: `這項${region}${category}新建設目前最新進度為何？`, a: `依「${src}」最新資訊，案件已進入新階段，確切時程以主管機關公告為準。` },
        { q: '開發案會串連周邊哪些交通或商業機能？', a: '撰寫時建議補入最近捷運／台鐵站點步行距離與鄰近商圈。' },
        { q: '要從哪裡追蹤後續官方公告？', a: '請點選本卡片「直達來源」或右側官方傳送門查核。' }
      ]
    });
  }
  const rank = { S: 0, A: 1, B: 2 };
  deduped.sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : (rank[a.grade] ?? 9) - (rank[b.grade] ?? 9)));
  const liveTop = deduped.slice(0, 36).map(({ _n, ...rest }) => rest);
  const next = { ...existing, updatedAt: twIsoNow(), updateSource: `GitHub Actions 每日 08:00 自動更新（${liveTop.length} 則即時＋${baseline.length} 則基準）`, items: [...liveTop, ...baseline] };
  await fs.writeFile(DATA_PATH, JSON.stringify(next, null, 2) + '\n', 'utf-8');
  console.log(`[DONE] ${liveTop.length} live + ${baseline.length} baseline`);
}
main().catch((e) => { console.error(e); process.exit(1); });
