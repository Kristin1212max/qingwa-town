/* 渲染验证：检查横屏布局的关键尺寸与内容完整性 */
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];

const created = {};
function mkEl(id) {
  const el = {
    id, _html: '', _text: '',
    style: new Proxy({}, { get: (t, k) => (k === 'display' || k === 'opacity' || k === 'color') ? '' : '', set: () => true }),
    classList: { add(){}, remove(){}, toggle(){}, contains(){ return false; } },
    appendChild(c){ this.children.push(c); return c; },
    addEventListener(){}, remove(){}, setAttribute(){}, removeChild(){}, focus(){}, blur(){}, click(){},
    textContent: '', value: '', dataset: {}, children: [], width: 0, height: 0,
    getContext: () => ctxMock,
    getBoundingClientRect: () => ({ left:0, top:0, width:800, height:500 }),
    querySelectorAll: () => [], querySelector: () => mkEl('q'),
  };
  Object.defineProperty(el, 'innerHTML', {
    get(){ return this._html; },
    set(v){
      this._html = v;
      // 真实浏览器里 innerHTML='' 会清空子节点，mock 必须照做，否则面板被重复调用后子元素虚增
      if (v === '' || v === null || v === undefined) this.children.length = 0;
    },
  });
  created[id] = el;
  return el;
}
const ctxMock = {
  clearRect(){}, fillRect(){}, save(){}, restore(){}, translate(){}, scale(){}, drawImage(){},
  set fillStyle(v){}, get fillStyle(){ return ''; },
  getImageData: () => ({ data: new Uint8ClampedArray(64) }),
  createRadialGradient: () => ({ addColorStop(){} }),
};
global.document = {
  getElementById: (id) => { if (!created[id]) mkEl(id); return created[id]; },
  querySelectorAll: (sel) => (sel === '.stab' ? [mkEl('s1'),mkEl('s2'),mkEl('s3'),mkEl('s4')] : []),
  querySelector: () => mkEl('q'),
  createElement: (t) => mkEl('new_' + t),
  body: { classList: { add(){}, remove(){} } },
  addEventListener(){},
};
global.window = global;
global.localStorage = { getItem: () => null, setItem(){}, removeItem(){} };
global.setInterval = () => 0; global.setTimeout = () => 0; global.clearTimeout = () => {};
global.requestAnimationFrame = () => 0;

let bootErr = null;
try { new Function(code)(); } catch(e) { bootErr = e; }
if (bootErr) { console.log('BOOT ERROR:', bootErr.message, '\n', bootErr.stack.split('\n').slice(0,5).join('\n')); process.exit(1); }

const ok = (n, c) => console.log((c ? 'PASS' : 'FAIL') + ' ' + n);
console.log('=== 渲染验证 ===');
ok('启动无报错', true);
const bl = created['build-list'];
ok('建造栏已填充', bl && bl.children.length > 0);
console.log('  建造栏卡片数:', bl ? bl.children.length : 0);
const ct = created['cat-tabs'];
ok('分类标签8个', ct && ct.children.length === 8);
console.log('  分类标签数:', ct ? ct.children.length : 0);
const gg = created['goods-grid'];
ok('商品面板13种', gg && gg.children.length === 13);
console.log('  商品格数:', gg ? gg.children.length : 0);
const cs = created['chain-status'];
ok('产业链状态非空', cs && cs.innerHTML.length > 0);
const fc = created['flow-chain'];
ok('产线图非空', fc && fc.innerHTML.length > 0);
const sl = created['tax-slider'];
ok('税率滑杆存在', !!sl);
const tv = created['tax-val'];
ok('税率值显示', !!(tv && (tv.innerHTML.length > 0 || tv.textContent.length > 0)));
console.log('  税率值:', tv ? (tv.textContent || tv.innerHTML) : 'N/A');
const sn = created['season-note'];
ok('季节说明非空', sn && sn.innerHTML.length > 0);
const sc = created['scenery-list'];
ok('景观列表非空', sc && sc.children.length > 0);
const grid = created['grid'];
ok('网格80格', grid && grid.children.length === 80);
console.log('  网格格数:', grid ? grid.children.length : 0);
const bldgs = created['bldgs'];
ok('建筑渲染层有内容', bldgs && bldgs.children.length > 0);
console.log('  建筑层元素数:', bldgs ? bldgs.children.length : 0);
const terrain = created['terrain'];
ok('地形canvas尺寸正确(160x128)', terrain && terrain.width === 160 && terrain.height === 128);
console.log('  地形canvas:', terrain ? terrain.width + 'x' + terrain.height : 'N/A');
