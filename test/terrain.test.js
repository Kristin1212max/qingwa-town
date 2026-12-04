/* 地形渲染验证：按格反查底色，输出 10x8 俯视图 + 路网连通性检查 */
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];

let ops = [];
const ctxMock = {
  clearRect(){ ops.push(['clear', 0,0,0,0, '']); },
  fillRect(x,y,w,h){ ops.push(['fill', x,y,w,h, this._c]); },
  save(){}, restore(){}, translate(){}, scale(){}, drawImage(){},
  set fillStyle(v){ this._c = v; }, get fillStyle(){ return this._c || '#000'; },
  getImageData: () => ({ data: new Uint8ClampedArray(256*256*4) }),
  createRadialGradient: () => ({ addColorStop(){} }),
};
const created = {};
function mkEl(id) {
  const el = {
    id, _html: '', _text: '',
    style: new Proxy({}, { get: (t,k) => (k==='display'||k==='opacity'||k==='color') ? '' : '', set: ()=>true }),
    classList: { add(){}, remove(){}, toggle(){}, contains(){ return false; } },
    appendChild(c){ this.children.push(c); return c; },
    addEventListener(){}, removeEvent(){}, setAttribute(){}, removeChild(){}, focus(){}, blur(){}, click(){},
    textContent:'', value:'', dataset:{}, children:[], width:0, height:0,
    getContext(){ return ctxMock; },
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

new Function(code)();

// 暴露引擎内部状态供断言使用
const engine = new Function(code + `
; return { get S(){return S;}, drawTerrain, currentSeason, GRID_W, GRID_H, isReachable, SEASONS,
  setMonth(m){ S.month = m; } };
`)();

const W = engine.GRID_W, H = engine.GRID_H;

// ---- 1. 各季俯视图（按精确 16x16 底色反查）----
const SEASON_CH = { spring:'g', summer:'G', autumn:'a', winter:'w' };
for (const season of engine.SEASONS) {
  engine.setMonth(season.months[0]);
  ops = [];
  engine.drawTerrain();
  const base = new Map();
  for (const f of ops) {
    if (f[0] !== 'fill') continue;
    const [, x, y, w, h, col] = f;
    if (w !== 16 || h !== 16) continue;             // 只要整格底色，排除噪点/描边/渐晕
    if (x % 16 !== 0 || y % 16 !== 0) continue;
    base.set(y/16*W + x/16, col);
  }
  console.log(`\n=== ${season.name}季（${season.key}）底色反查 ===`);
  console.log(`  命中格数: ${base.size} / ${W*H}`);
  const legend = {};
  let line = '';
  for (let cy = 0; cy < H; cy++) {
    line = '';
    for (let cx = 0; cx < W; cx++) {
      const col = base.get(cy*W + cx) || '';
      const isGrass = engine.SEASONS.find(s=>s.key===season.key).grass.includes(col);
      const isDirt = ['#c2a172','#b08e5f','#d3b488','#bfa377','#9a958c','#8b877f','#a8a39a','#96918a',
                      '#b09a6a','#9d8859','#c1ab7c','#a89465'].includes(col);
      const ch = isGrass ? SEASON_CH[season.key] : isDirt ? '#' : '?';
      legend[ch] = (legend[ch]||0)+1;
      line += ch;
    }
    console.log('  ' + line);
  }
  console.log('  分布:', JSON.stringify(legend));
}

// ---- 2. 路网连通性（以 S.cells 为准）----
console.log('\n=== 路网与建筑布局 ===');
const cells = engine.S.cells;
const roadIdx = [];
cells.forEach((b,i)=>{ if (b==='road') roadIdx.push(i); });
console.log('  道路格数:', roadIdx.length);
const coord = i => `(${i%W},${(i/W)|0})`;
console.log('  道路坐标:', roadIdx.map(coord).join(' '));

// 曼哈顿邻接是否连成一片
const roadSet = new Set(roadIdx);
let comps = 0; const seen = new Set();
for (const i of roadIdx) {
  if (seen.has(i)) continue;
  comps++;
  const stack=[i]; seen.add(i);
  while (stack.length) {
    const c = stack.pop();
    const cx=c%W, cy=(c/W)|0;
    for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx=cx+dx, ny=cy+dy;
      if (nx<0||ny<0||nx>=W||ny>=H) continue;
      const n = ny*W+nx;
      if (roadSet.has(n) && !seen.has(n)) { seen.add(n); stack.push(n); }
    }
  }
}
console.log('  路网连通块数:', comps, comps===1 ? '(全连通 ✓)' : '(断裂 ✗)');

// 建筑是否都可达
const buildings = cells.map((b,i)=>({b,i})).filter(x=>x.b && x.b!=='road');
console.log('  建筑数:', buildings.length);
const unreachable = buildings.filter(x=>!engine.isReachable(x.i)).map(x=>x.b+'@'+coord(x.i));
console.log('  不可达建筑:', unreachable.length ? unreachable.join(' ') : '无 ✓');
console.log('  建筑清单:', buildings.map(x=>x.b).join(' '));

// ---- 3. 季节判定一致性 ----
console.log('\n=== 季节映射 ===');
for (let m=1;m<=12;m++) {
  engine.setMonth(m);
  console.log(`  ${String(m).padStart(2)}月 → ${engine.currentSeason().name}季 (${engine.currentSeason().key})`);
}
