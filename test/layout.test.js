/* 布局回归测试：守护「主街连通 / 建筑贴路 / 存档自愈」三条铁律 */
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? '  → ' + extra : '')); }
}

/* ---- DOM mock ---- */
const created = {};
function mkEl(id) {
  const el = {
    id, _html: '', _text: '',
    style: new Proxy({}, { get: (t,k) => (k==='display'||k==='opacity'||k==='color') ? '' : '', set: ()=>true }),
    classList: { add(){}, remove(){}, toggle(){}, contains(){ return false; } },
    appendChild(c){ this.children.push(c); return c; },
    addEventListener(){}, removeEvent(){}, setAttribute(){}, removeChild(){}, focus(){}, blur(){}, click(){},
    textContent:'', value:'', dataset:{}, children:[], width:0, height:0,
    getContext(){ return { clearRect(){}, fillRect(){}, save(){}, restore(){}, translate(){},
      set fillStyle(v){}, drawImage(){}, getImageData: ()=>({data:new Uint8ClampedArray(256*256*4)}),
      createRadialGradient: ()=>({addColorStop(){}}) }; },
    getBoundingClientRect: () => ({ left:0, top:0, width:800, height:500 }),
    querySelectorAll: ()=>[], querySelector: ()=>mkEl('q'),
  };
  Object.defineProperty(el, 'innerHTML', { get(){return this._html;}, set(v){this._html=v;} });
  created[id] = el; return el;
}
global.document = {
  getElementById: (id) => { if(!created[id]) mkEl(id); return created[id]; },
  querySelectorAll: (sel) => (sel==='.stab' ? [mkEl('s1'),mkEl('s2'),mkEl('s3'),mkEl('s4')] : []),
  querySelector: ()=>mkEl('q'), createElement: (t)=>mkEl('new_'+t),
  body:{classList:{add(){},remove(){}}}, addEventListener(){},
};
global.window = global;
global.localStorage = { getItem:()=>null, setItem(){}, removeItem(){} };
global.setInterval = ()=>0; global.setTimeout = ()=>0; global.clearTimeout = ()=>{};
global.requestAnimationFrame = ()=>0;

const E = new Function(code + `
; return { get S(){return S;}, set S(v){S=v;}, GRID_W, GRID_H,
  initialCells, legacyInitCells, sameLayout, cellsReach, isReachable,
  repairOrphanBuildings, footprintOf, bldgSize, count, setState(s){ S = s; } };
`)();

const W = E.GRID_W, H = E.GRID_H;
const coord = i => `(${i%W},${(i/W)|0})`;

/* ---- 路网连通块数 ---- */
function roadComponents(cells) {
  const road = new Set();
  cells.forEach((b,i)=>{ if(b==='road') road.add(i); });
  let comps = 0; const seen = new Set();
  for (const i of road) {
    if (seen.has(i)) continue;
    comps++;
    const stack = [i]; seen.add(i);
    while (stack.length) {
      const c = stack.pop(), cx = c%W, cy = (c/W)|0;
      for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx = cx+dx, ny = cy+dy;
        if (nx<0||ny<0||nx>=W||ny>=H) continue;
        const n = ny*W+nx;
        if (road.has(n) && !seen.has(n)) { seen.add(n); stack.push(n); }
      }
    }
  }
  return comps;
}
/* 所有建筑是否至少一格贴路（多格建筑按整块占地） */
function orphanCells(cells) {
  const bad = [];
  cells.forEach((b, i) => {
    if (!b || b === 'road') return;
    const fp = E.footprintOf(cells, i, b);
    if (!fp.some(c => E.cellsReach(cells, c))) bad.push(b + '@' + coord(i));
  });
  return bad;
}

/* ========== 1. 新初始布局 ========== */
console.log('\n【1】新初始布局');
const init = E.initialCells();
ok('格数正确 (' + init.length + ')', init.length === W*H);
ok('主街横贯全宽（10 格连续）', (() => {
  for (let x=0;x<W;x++) if (init[4*W+x] !== 'road') return false;
  return true;
})());
ok('路网只有一个连通块', roadComponents(init) === 1, '实得 ' + roadComponents(init));
ok('没有孤立建筑', orphanCells(init).length === 0, orphanCells(init).join(' '));
const roadN = init.filter(b=>b==='road').length;
const bldgN = init.filter(b=>b && b!=='road').length;
console.log('    道路 ' + roadN + ' 格，建筑 ' + bldgN + ' 座：' +
  init.map((b,i)=>b&&b!=='road'?b:'').filter(Boolean).join(' '));

/* ========== 2. 旧布局（v0.7 发布版）确实有问题 ========== */
console.log('\n【2】旧版初始布局复现历史 bug');
const legacy = E.legacyInitCells();
ok('旧布局路网断裂（应 >1 连通块）', roadComponents(legacy) > 1, '实得 ' + roadComponents(legacy));
ok('旧布局存在孤立建筑', orphanCells(legacy).length > 0, orphanCells(legacy).join(' '));

/* ========== 3. 存档自愈：未动过 → 整档替换 ========== */
console.log('\n【3】存档自愈');
const savedLv = {}; savedLv[3*W+2] = 3;   // 旧布局 (2,3) 民居升到 Lv3
const legacySave = { cells: legacy.slice(), lv: Object.assign({}, savedLv) };
// 模拟 load() 的自愈分支
let healed;
if (E.sameLayout(legacySave.cells, E.legacyInitCells())) {
  const oldCells = legacySave.cells, oldLv = legacySave.lv || {};
  const nc = E.initialCells(), nl = {};
  for (let i=0;i<oldCells.length;i++) {
    if (!oldCells[i] || oldLv[i] === undefined) continue;
    for (let j=0;j<nc.length;j++) {
      if (nc[j] === oldCells[i] && nl[j] === undefined) { nl[j] = oldLv[i]; break; }
    }
  }
  legacySave.cells = nc; legacySave.lv = nl; healed = 'init';
}
ok('未动过的旧档 → 整档替换为修正版', healed === 'init' && E.sameLayout(legacySave.cells, E.initialCells()));
ok('替换后路网连通', roadComponents(legacySave.cells) === 1);
ok('替换后无孤立建筑', orphanCells(legacySave.cells).length === 0, orphanCells(legacySave.cells).join(' '));
ok('升级等级随建筑迁移（Lv3 未丢）', Object.values(legacySave.lv).includes(3), JSON.stringify(legacySave.lv));

/* ========== 4. 存档自愈：玩家动过 → 只挪孤零建筑 ========== */
console.log('\n【4】玩家动过布局时');
const custom = E.legacyInitCells().slice();
// 玩家在街边（(0,3)，紧贴主街 (0,4)）盖了个新房并升级
custom[3*W+0] = 'house';
const customLv = {}; customLv[3*W+0] = 2;
const before = E.sameLayout(custom, E.legacyInitCells());
const n = E.repairOrphanBuildings(custom, customLv);
ok('玩家布局被识别为「动过」', !before);
ok('孤零建筑被挪走（yamen 落到贴路位）', orphanCells(custom).length === 0,
   'n=' + n + ' 残留=' + orphanCells(custom).join(' '));
ok('玩家自己的新房仍在原位', custom[3*W+0] === 'house');
ok('玩家新房的升级等级保留', customLv[3*W+0] === 2, JSON.stringify(customLv));
ok('孤零建筑总数 = 1（只有衙门悬空）', n === 1, '实得 ' + n);

/* ========== 5. 道路解锁建造权 ========== */
console.log('\n【5】道路核心化');
E.setState({ cells: E.initialCells() });
const S = E.S;
let reachable = 0, unreachable = 0;
for (let i=0;i<W*H;i++) {
  if (S.cells[i]) continue;
  if (E.isReachable(i)) reachable++; else unreachable++;
}
ok('主街两侧一格可建（可达格 > 0）', reachable > 0, '可达 ' + reachable);
ok('远处未铺路处不可建', unreachable > 0, '不可达 ' + unreachable);
// 铺一格支路后，其上方的格子应解锁
const beforeUp = E.isReachable(2*W+0);
S.cells[3*W+0] = 'road';
ok('铺支路后上方格子解锁', !beforeUp && E.isReachable(2*W+0));
ok('铺路后路网仍单连通', roadComponents(S.cells) === 1);

console.log(`\n===== 结果：${pass} 通过 / ${fail} 失败 =====`);
process.exit(fail ? 1 : 0);
