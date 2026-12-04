/* 一键跑全套回归测试：node test/run-all.js */
const { execFileSync } = require('child_process');
const path = require('path');

const SUITES = [
  ['布局铁律', 'layout.test.js'],
  ['开局经济', 'economy.test.js'],
  ['渲染结构', 'render.test.js'],
  ['地形渲染', 'terrain.test.js'],
];

let failed = 0;
for (const [name, file] of SUITES) {
  console.log('\n' + '='.repeat(56));
  console.log(`▶ ${name}  (test/${file})`);
  console.log('='.repeat(56));
  try {
    const out = execFileSync(process.execPath, [path.join(__dirname, file)], {
      encoding: 'utf8', cwd: path.join(__dirname, '..'),
    });
    console.log(out.trim());
  } catch (e) {
    failed++;
    console.log((e.stdout || '') + (e.stderr || ''));
  }
}
console.log('\n' + '='.repeat(56));
console.log(failed ? `✗ ${failed} 个套件报错` : '✓ 全部套件跑完');
