/* v0.7 引擎运行时验证：用 Node 模拟 12 个月，检查产业链闭环 */
const fs = require('fs');
const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
const m = html.match(/<script>([\s\S]*?)<\/script>/);
const code = m[1];

// 提取需要的部分并 mock DOM
const noop = () => {};
const mockEl = () => ({
  style: new Proxy({}, { get:(t,k)=> k==='display'||k==='opacity' ? '' : '', set:()=>true }),
  classList: { add:noop, remove:noop, toggle:noop, contains:()=>false },
  appendChild:noop, addEventListener:noop, remove:noop, setAttribute:noop,
  textContent:'', innerHTML:'', value:'', dataset:{},
  getContext: () => ({
    clearRect:noop, fillRect:noop, save:noop, restore:noop, translate:noop, scale:noop,
    set fillStyle(v){}, get fillStyle(){return '';},
    getImageData: () => ({data:new Uint8ClampedArray(64)}),
    createRadialGradient: () => ({ addColorStop:noop }),
    drawImage:noop, clearRect_:noop,
  }),
  getBoundingClientRect: () => ({left:0,top:0,width:100,height:100}),
  querySelectorAll: () => [],
});
global.document = {
  getElementById: mockEl, querySelectorAll: () => [], querySelector: () => mockEl(),
  createElement: mockEl, body: { classList: { add:noop, remove:noop } },
  addEventListener: noop,
};
global.window = global;
global.localStorage = { getItem:()=>null, setItem:noop, removeItem:noop };
global.setInterval = noop; global.setTimeout = noop; global.clearTimeout = noop;
global.requestAnimationFrame = noop;

// 找到引擎相关函数的源码区间
function extract(from, to) {
  const a = code.indexOf(from);
  const b = code.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error('extract failed: ' + from);
  return code.slice(a, b);
}

// 状态构造
const GRID_W = 10, GRID_H = 8;
const S = {
  cells: new Array(80).fill(null), lv:{}, silver:2000, grain:200, pop:20, sat:70,
  goods:{}, tax:3, year:1, month:1, level:3, gameOver:false, townName:'青瓦镇',
  prestige:0, suspicion:0, troops:0,
};
const c = (x,y)=>y*GRID_W+x;
for (let x=1;x<=8;x++) S.cells[c(x,4)] = 'road';
S.cells[c(2,3)]='house'; S.cells[c(7,3)]='house'; S.cells[c(3,3)]='farm';
S.cells[c(6,3)]='farm'; S.cells[c(4,2)]='yamen'; S.cells[c(4,5)]='market';
S.cells[c(3,5)]='well';
// 产业链设施
S.cells[c(2,2)]='mill'; S.cells[c(7,2)]='field'; S.cells[c(6,2)]='fishpond';
S.cells[c(5,3)]='restaurant'; S.cells[c(3,2)]='winery';

function grabObj(name) {
  const re = new RegExp('const ' + name + ' = \\{');
  const a = html.search(re);
  if (a < 0) throw new Error('no ' + name);
  const start = html.indexOf('{', a);
  let depth = 0, i = start;
  for (; i < html.length; i++) {
    if (html[i] === '{') depth++;
    else if (html[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  return html.slice(start, i);
}
function grabArr(name) {
  const re = new RegExp('const ' + name + ' = \\[');
  const a = html.search(re);
  if (a < 0) throw new Error('no ' + name);
  const start = html.indexOf('[', a);
  let depth = 0, i = start;
  for (; i < html.length; i++) {
    if (html[i] === '[') depth++;
    else if (html[i] === ']') { depth--; if (depth === 0) { i++; break; } }
  }
  return html.slice(start, i);
}
const BUILDINGS = new Function('return (' + grabObj('BUILDINGS') + ')')();
const GOODS = new Function('return (' + grabObj('GOODS') + ')')();
const TAX_LEVELS = new Function('return (' + grabArr('TAX_LEVELS') + ')')();
const SEASONS = new Function('return (' + grabArr('SEASONS') + ')')();
const SCENE_COMBOS = new Function('return (' + grabArr('SCENE_COMBOS') + ')')();
const CHAIN_FLOW = new Function('return (' + grabArr('CHAIN_FLOW') + ')')();
const UPGRADEABLE = new Function('return (' + grabObj('UPGRADEABLE') + ')')();

// 直接执行整个引擎段（自带常量），并挂到全局对象
const engineCode =
  'const BUILDINGS = ' + JSON.stringify(BUILDINGS) + ';'
  + 'const GOODS = ' + JSON.stringify(GOODS) + ';'
  + 'const UPGRADEABLE = ' + JSON.stringify(UPGRADEABLE) + ';'
  + code.slice(code.indexOf('const GRID_W = 10, GRID_H = 8;'), code.indexOf('const MONTH_MS'))
  + '\n' + (function(){ const a = code.indexOf('function count(b)'); let d=0,i=a; for(;i<code.length;i++){ if(code[i]==='{')d++; else if(code[i]==='}'){d--; if(d===0){i++;break;}} } return code.slice(a,i); })()
  + '\n' + (function(){ const a = code.indexOf('function cellLv(i)'); let d=0,i=a; for(;i<code.length;i++){ if(code[i]==='{')d++; else if(code[i]==='}'){d--; if(d===0){i++;break;}} } return code.slice(a,i); })()
  + '\nreturn { runIndustryChain, currentSeason, trafficIndex, sceneScore, sceneBonus, isReachable, canPlaceAt, bldgSize, cellOwner, count, cellLv, addGoods, goodsCap };';
const E = new Function('S','toast', engineCode)(S, (m)=>{ /* stub */ });

// ---- 测试 1：产业链闭环 ----
console.log('=== 测试1：产业链 12 个月推演 ===');
for (let mo = 1; mo <= 12; mo++) {
  const season = E.currentSeason();
  const rep = E.runIndustryChain(season);
  const goodsStr = Object.keys(S.goods).filter(g=>S.goods[g]>0).map(g=>`${GOODS[g].name}${S.goods[g]}`).join(' ') || '空';
  console.log(`第${mo}月(${season.name}) 银=${Math.round(S.silver)} 库存: ${goodsStr}`);
  if (rep.idle.length) console.log(`   停工: ${rep.idle.map(i=>BUILDINGS[i.key].name+'('+i.reason+')').join(', ')}`);
  if (mo===3) console.log(`   产出:${JSON.stringify(rep.produced)} 加工:${JSON.stringify(rep.crafted)} 售出:${JSON.stringify(rep.sold)} 消费:${JSON.stringify(rep.served)}`);
  S.month++; if (S.month > 12) S.month = 1;
}

// ---- 测试 2：验证断链机制 ----
console.log('\n=== 测试2：断链机制（拆掉磨坊后面粉停产）===');
S.goods = {}; S.silver = 1000;
const millIdx = c(2,2);
const millKey = S.cells[millIdx];
S.cells[millIdx] = null;  // 拆掉磨坊
let rep = E.runIndustryChain(E.currentSeason());
console.log('拆磨坊后 面粉存量 =', S.goods.flour || 0, '（应为0，链条断裂）');
S.cells[millIdx] = millKey;
rep = E.runIndustryChain(E.currentSeason());
console.log('恢复磨坊后 面粉存量 =', S.goods.flour || 0, '（应>0，链条恢复）');

// ---- 测试 3：道路可达性 ----
console.log('\n=== 测试3：道路可达性 ===');
console.log('近路格(2,3) 可达 =', E.isReachable(c(2,3)));
console.log('远路格(0,0) 可达 =', E.isReachable(c(0,0)), '（应为false）');
console.log('placeAt(0,0,house) =', E.canPlaceAt(c(0,0), 'house'), '（应报超出镇界或已有建筑）');

// ---- 测试 4：税率影响 ----
console.log('\n=== 测试4：税率对收入影响 ===');
for (const t of [0, 3, 6]) {
  S.tax = t;
  const tr = E.trafficIndex();
  console.log(`${TAX_LEVELS[t].name}税: 收入倍率 ${TAX_LEVELS[t].mul}, 满意度/月 ${TAX_LEVELS[t].sat}, 客流 ${tr.toFixed(2)}`);
}
S.tax = 3;

// ---- 测试 5：多格占地 ----
console.log('\n=== 测试5：多格建筑占地 ===');
console.log('酒楼 sz =', E.bldgSize('restaurant'), '（应为2,2）');
console.log('书院 sz =', E.bldgSize('academy'));
S.cells[c(0,0)] = 'restaurant';
console.log('放置酒楼于(0,0)后 (1,0) 的 owner =', E.cellOwner(c(1,0)), '（应为restaurant，表示占地生效）');
S.cells[c(0,0)] = null;

// ---- 测试 6：四季产量差异 ----
console.log('\n=== 测试6：四季原料产量 ===');
for (const s of SEASONS) {
  S.goods = {};
  S.cells[c(3,3)] = 'farm'; S.cells[c(6,3)] = 'farm';
  S.cells[c(7,2)] = 'teahill';
  E.runIndustryChain(s);
  console.log(`${s.name}: 粮=${S.goods.grain||0} 茶=${S.goods.tea||0}（冬应休耕）`);
}
S.cells[c(7,2)] = null;
