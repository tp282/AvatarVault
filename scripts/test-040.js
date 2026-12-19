'use strict';
// 0.4.0 回归：导入素材禁止自动匹配类目，一律归入默认的「未分类」(other)
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const os = require('os');
const { ingestPath } = require('../lib/ingest');
const { classify } = require('../lib/classify');
const { writeStoreZip } = require('../lib/zipwrite');

function assert(cond, msg) {
  if (!cond) throw new Error('断言失败：' + msg);
  console.log('✓ ' + msg);
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'av040-'));
  const root = path.join(tmp, 'lib');
  fs.mkdirSync(root, { recursive: true });

  // 1) classify() 本身不再匹配关键词
  assert(classify(['Assets/Kikyo/Body/Kikyo_Body.fbx', 'Assets/cloth/dress.mat'], '服装 套装') === 'other',
    'classify() 始终返回 other');

  // 2) 名称/路径明显是服装的 zip → other
  const zipSrc = path.join(tmp, 'JK制服_连衣裙_pack.zip');
  // 用一个真实文件写 zip，避免空 zip
  const dummy = path.join(tmp, 'dress.fbx');
  fs.writeFileSync(dummy, 'fakefbx');
  await writeStoreZip(zipSrc, [{ name: 'JK/outfit_dress.fbx', absPath: dummy, size: fs.statSync(dummy).size }]);

  // 3) 文件名明显是素体/妆容的单文件与文件夹 → other
  const fbx = path.join(tmp, 'Kikyo_body_avatar.fbx');
  fs.writeFileSync(fbx, 'fakefbx');
  const folder = path.join(tmp, 'MakeupSet_妆容');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'makeup_eyeshadow.png'), 'fakeimg');
  fs.writeFileSync(path.join(folder, 'facial.mat'), '%YAML');

  const cases = [zipSrc, fbx, folder];
  for (const p of cases) {
    const entry = await ingestPath(root, p, { onProgress: () => {} });
    assert(entry.category === 'other', `${path.basename(p)} → category=other（实际 ${entry.category}）`);
    assert(entry.categorySource === 'default', `${path.basename(p)} → categorySource=default（实际 ${entry.categorySource}）`);
  }

  // 4) 手机端源码：入库不再调用 classify
  const mobileSrc = fs.readFileSync(path.join(__dirname, '..', 'mobile', 'assets', 'app', 'app.js'), 'utf8');
  assert(!/category\s*=\s*parsed\s*\?\s*classify/.test(mobileSrc), '手机端入库代码不再调用 classify');
  assert(/const category = 'other'/.test(mobileSrc), '手机端入库固定为 other');

  console.log('\n0.4.0 回归全部通过');
  console.log('工作目录: ' + tmp);
})().catch((err) => {
  console.error('\n0.4.0 回归失败：', err.message);
  process.exit(1);
});