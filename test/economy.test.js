/* 开局经济推演：从真实 newState() 起跑 24 个月，看银两/粮食/人口/满意度曲线 */
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];

/* 确定性随机，保证每次跑出来的曲线一致 */
let _seed = 20261204;
Math.random = () => { _seed = (_seed * 1103515245 + 12345) & 0x7fffffff; return _seed / 0x7fffffff; };

const noop = () => {};
function mkEl(id) {
  const el = {
    id, _html:'', _text:'',
    style: new Proxy({}, { get:(t,k)=> (k==='display'||k==='opacity'||k==='color') ? '' : '', set:()=>true }),
    classList: { add:noop, remove:noop, toggle:noop, contains:()=>false },
    appendChild(c){ this.children.push(c); return c; },
    addEventListener:noop, removeEvent:noop, setAttribute:noop, removeChild:noop,
    focus:noop, blur:noop, click:noop,
    textContent:'', value:'', dataset:{}, children:[], width:0, height:0,
    getContext: () => ({ clearRect:noop, fillRect:noop, save:noop, restore:noop, translate:noop,
      scale:noop, set fillStyle(v){}, get fillStyle(){return '';},
      getImageData: ()=>({data:new Uint8ClampedArray(64)}),
      createRadialGradient: ()=>({addColorStop:noop}), drawImage:noop }),
    getBoundingClientRect: () => ({ left:0, top:0, width:800, height:500 }),
    querySelectorAll: ()=>[], querySelector: ()=>mkEl('q'),
  };
  Object.defineProperty(el, 'innerHTML', { get(){return this._html;}, set(v){ this._html=v; if(!v) this.children.length=0; } });
  return el;
}
global.document = {
  getElementById: (id)=>mkEl(id),
  querySelectorAll: ()=>[], querySelector: ()=>mkEl('q'),
  createElement: (t)=>mkEl('new_'+t),
  body:{ classList:{ add:noop, remove:noop } }, addEventListener:noop,
};
global.window = global;
global.localStorage = { getItem:()=>null, setItem:noop, removeItem:noop };
global.setInterval = noop; global.setTimeout = noop; global.clearTimeout = noop;
global.requestAnimationFrame = noop;

const E = new Function(code + `
; return { get S(){return S;}, newState, monthlyTick, currentSeason,
  trafficIndex, sceneScore, count, cellLv, UPGRADEABLE,
  setState(s){ S = s; }, monthly: () => { monthlyTick(); } };
`)();

E.setState(E.newState());
const S = E.S;

console.log('=== 开局配置 ===');
console.log('  布局:', S.cells.map((b,i)=>b&&b!=='road'?b:'').filter(Boolean).join(' '));
console.log('  银两', S.silver, '| 粮食', S.grain, '| 人口', S.pop, '| 满意度', S.sat,
            '| 税率档', S.tax, '| 月份', S.month);
console.log('  客流指数', E.trafficIndex().toFixed(3), '| 景致', E.sceneScore());
const cap = () => { let c=0; S.cells.forEach((b,i)=>{ if(b==='house') c += E.UPGRADEABLE.house[E.cellLv(i)-1]; if(b==='courtyard') c+=14; }); return c; };
console.log('  人口上限', cap());

console.log('\n=== 24 个月推演（不花钱、不扩建，纯自然增长）===');
console.log('  月份 季节  银两   粮食  人口  满意  客流   备注');
let minGrain = 999, minSat = 999, famine = 0;
for (let i = 1; i <= 24; i++) {
  E.monthly();
  const s = E.currentSeason();
  if (S.grain < minGrain) minGrain = S.grain;
  if (S.sat < minSat) minSat = S.sat;
  const note = [];
  if (S.grain <= 0) { note.push('饥荒'); famine++; }
  if (S.sat < 20) note.push('民心动荡');
  if (S.pop <= 0) note.push('人口归零');
  console.log(`  ${String(S.year)}年${String(S.month).padStart(2)}月  ${s.name}  ` +
    `${String(S.silver).padStart(5)}  ${String(S.grain).padStart(5)}  ${String(S.pop).padStart(4)}  ` +
    `${String(S.sat).padStart(4)}  ${E.trafficIndex().toFixed(2)}  ${note.join(' ')}`);
}
console.log('\n  最低粮食', minGrain, '| 最低满意度', minSat, '| 饥荒月数', famine);
console.log('  终局: 银两', S.silver, '| 粮食', S.grain, '| 人口', S.pop, '| 满意度', S.sat, '| 人口上限', cap());

/* 玩家视角：能不能用初始 150 两做出第一笔投资 */
console.log('\n=== 150 两开局可选项 ===');
const B = new Function(code.match(/const BUILDINGS = \{[\s\S]*?\n\};/)[0] + '; return BUILDINGS;')();
const affordable = Object.entries(B).filter(([k,d]) => d.unlock===0 && d.cost<=150)
  .map(([k,d])=>`${d.name}(${d.cost}两)`);
console.log('  零级解锁且 ≤150 两:', affordable.join(' '));
const firstRoads = Math.floor(150/10);
console.log('  全铺路可铺', firstRoads, '格；或', Math.floor(150/40), '座农田；或', Math.floor(150/50), '座民居；或 1 座集市(80)+', Math.floor((150-80)/40), '座农田');

/* ========== 府城规模压力测试：粮食上限够不够过冬 ========== */
console.log('\n=== 府城压力测试（80 人，月耗 40 粮，冬季 3 个月零产出）===');
function fuchengScenario(granaryCount, label) {
  const st = E.newState();
  st.cells = new Array(80).fill(null);
  const c = (x,y)=>y*10+x;
  for (let x=0;x<10;x++) st.cells[c(x,4)] = 'road';
  // 20 座民居 → 人口上限 20×4+2 = 82，够撑府城的 80 人
  const houseSpots = [];
  for (let x=0;x<8;x++) houseSpots.push(c(x,2));
  for (let x=0;x<8;x++) houseSpots.push(c(x,6));
  for (let x=0;x<4;x++) houseSpots.push(c(x,1));
  houseSpots.forEach(i => st.cells[i] = 'house');
  // 6 座农田，春季产粮 48/月
  for (let i=0;i<6;i++) st.cells[c(1+i, 3)] = 'farm';
  for (let i=0;i<granaryCount;i++) st.cells[c(1+i, 5)] = 'granary';
  st.pop = 80; st.silver = 500; st.sat = 70; st.month = 12; st.level = 3;
  st.grain = 60 + granaryCount * 60;          // 入冬前把粮仓存满
  E.setState(st);
  const G = () => E.S;                        // 始终读引擎当前状态，别用捕获的旧引用
  let starved = 0, minG = 999, log = [];
  for (let i=0;i<3;i++) {                     // 只跑冬季 3 个月
    E.monthly();
    minG = Math.min(minG, G().grain);
    if (G().grain <= 0) starved++;
    log.push(`    ${G().month}月 粮${String(G().grain).padStart(4)} 人${G().pop} 满意${G().sat}`);
  }
  console.log(`  ${label}（粮仓${granaryCount}座，上限${60+granaryCount*60}）：`);
  log.forEach(l=>console.log(l));
  const okWinter = starved === 0 && G().pop >= 80;
  console.log(`    → ${okWinter ? '✓ 平安过冬' : '✗ 饥荒，人口流失 '+(80-G().pop)+' 人'}`);
  return okWinter;
}
fuchengScenario(0, '一座粮仓都不建');
fuchengScenario(1, '只建一座粮仓');
fuchengScenario(2, '建两座粮仓');
fuchengScenario(3, '建三座粮仓');


/* ========== 四季原料产量（完整引擎口径，取代旧的源码截取式测试） ========== */
console.log('\n=== 四季原料产量（各 1 座：农田 / 茶山 / 渔场）===');
function seasonYield(month) {
  const st = E.newState();
  st.cells = new Array(80).fill(null);
  const c = (x,y)=>y*10+x;
  for (let x=0;x<10;x++) st.cells[c(x,4)] = 'road';
  st.cells[c(1,3)] = 'farm'; st.cells[c(2,3)] = 'teahill'; st.cells[c(3,3)] = 'fishpond';
  st.pop = 0; st.silver = 0; st.grain = 0; st.sat = 50; st.month = month; st.level = 0;
  E.setState(st);
  E.monthly();
  const g = E.S.goods || {};
  return { grain: +(g.grain||0).toFixed(2), tea: +(g.tea||0).toFixed(2), fish: +(g.fish||0).toFixed(2) };
}
const EXPECT = {
  3:  { grain: 8.8,  tea: 6.0,  fish: 5 },   // 春
  6:  { grain: 9.6,  tea: 6.0,  fish: 6.5 }, // 夏
  9:  { grain: 11.2, tea: 3.2,  fish: 5 },   // 秋
  12: { grain: 0,    tea: 1.2,  fish: 2.5 }, // 冬
};
let seasonFail = 0;
for (const m of [3,6,9,12]) {
  const y = seasonYield(m), e = EXPECT[m];
  const good = Math.abs(y.grain-e.grain)<0.05 && Math.abs(y.tea-e.tea)<0.05 && Math.abs(y.fish-e.fish)<0.05;
  if (!good) seasonFail++;
  console.log(`  ${String(m).padStart(2)}月 粮${String(y.grain).padStart(5)} 茶${String(y.tea).padStart(4)} 鱼${String(y.fish).padStart(4)}  ` +
    `期望 粮${e.grain} 茶${e.tea} 鱼${e.fish}  ${good ? '✓' : '✗'}`);
}
console.log(seasonFail ? `  ✗ ${seasonFail} 项季节系数不符` : '  ✓ 四季系数全部符合 NUMERICS.md（农田 冬0/春1.1/夏1.2/秋1.4）');
