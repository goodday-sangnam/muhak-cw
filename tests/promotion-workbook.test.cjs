const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const importer = fs.readFileSync(path.join(root, 'promotion-workbook-import.js'), 'utf8');
const xlsx = require('../vendor/xlsx-0.20.3.min.js');
const context = { XLSX: xlsx };
vm.runInNewContext(importer.replace('  setup();', '  globalThis.parsers = {parseGoals, parseWorkbook};'), context);
const { parseGoals, parseWorkbook } = context.parsers;

function fixture() {
  const sheets = {};
  const specs = [
    ['담금주', 'R3', 'U3', 'R', 'S', 5, '본'],
    ['대용량', 'Q21', 'T21', 'Q', 'R', 23, '박스'],
    ['블루문', 'Q22', 'T22', 'Q', 'R', 24, '박스'],
    ['톡소다캔', 'S26', 'V26', 'S', 'T', 28, '박스'],
    ...['매실마을', '가을국화', '자두', '모히또', '딸기톡'].map(s => [s, null, 'N3', 'K', 'L', 8, '박스'])
  ];
  for (const [name, header, unit, nameCol, valueCol, start, unitName] of specs) {
    const sheet = sheets[name] = { [unit]: { v: unitName }, [`${nameCol}${start}`]: { v: '담당자' }, [`${valueCol}${start}`]: { v: 10 }, [`${nameCol}${start + 1}`]: { v: '합계' } };
    if (header) sheet[header] = { v: '12월 목표' };
  }
  return { Sheets: sheets };
}

test('엑셀 목표는 단위와 세부품목 범위를 유지하고 병 목표를 합산한다', () => {
  const goals = parseGoals(fixture(), '2026-12');
  const bottle = goals.find(g => g.product === '담금주');
  const soda = goals.find(g => g.detail === '톡소다 병');
  const cans = goals.find(g => g.detail === '톡소다 캔');
  assert.equal(bottle.targetUnit, '본');
  assert.equal(bottle.goalScopeAll, true);
  assert.equal(soda.target, 30);
  assert.equal(soda.sourceSheets.length, 3);
  assert.equal(cans.target, 10);
  const wrongMonth = fixture();
  wrongMonth.Sheets['블루문'].Q22.v = '11월 목표';
  assert.throws(() => parseGoals(wrongMonth, '2026-12'), /월 목표 표기가/);
  const missingGoal = fixture();
  delete missingGoal.Sheets['담금주'].S5;
  assert.throws(() => parseGoals(missingGoal, '2026-12'), /목표 수량/);
});

test('본 목표는 모든 세부품목의 본 수량을 사용하고 미확인 수량은 달성률을 숨긴다', () => {
  const app = fs.readFileSync(path.join(root, 'app.html'), 'utf8');
  const fn = app.match(/^function actualFor\(goal,rows\).+$/m)[0];
  const actualFor = vm.runInNewContext(`(${fn})`);
  const goal = { managerName: '담당자', product: '담금주', targetUnit: '본', goalScopeAll: true };
  const records = [
    { managerName: '담당자', product: '담금주', detail: '5L', quantity: 2, quantityBottle: 4 },
    { managerName: '담당자', product: '담금주', detail: '3.6L', quantity: 3, quantityBottle: 12 }
  ];
  assert.equal(actualFor(goal, records), 16);
  records.push({ managerName: '담당자', product: '담금주', quantity: 1 });
  assert.equal(actualFor(goal, records), null);
});

test('대량 저장은 청크로 처리하고 부분 실패 후 재시도하며 다른 자료를 보존한다', async () => {
  const html = fs.readFileSync(path.join(root, 'shared-portal.html'), 'utf8');
  const save = html.match(/^window\.persistPortalCollection=\(key,value,oldValue\).+$/m)[0];
  const database = new Map([['unrelated', { id: 'unrelated' }]]);
  const calls = [];
  let failAt = 2;
  const client = {
    from() {
      return {
        upsert(chunk) {
          return { async select() {
            calls.push(['upsert', chunk.length]);
            if (calls.filter(c => c[0] === 'upsert').length === failAt) {
              return { error: new Error('network failure') };
            }
            for (const { id, data } of chunk) database.set(id, data);
            return { data: chunk.map(({ id }) => ({ id })) };
          } };
        },
        delete() {
          return { async in(_, ids) {
            calls.push(['delete', ids.length]);
            ids.forEach(id => database.delete(id));
            return {};
          } };
        },
        select() {
          return { async in(_, ids) {
            return { data: ids.filter(id => database.has(id)).map(id => ({ id })) };
          } };
        }
      };
    }
  };
  const env = { window: {}, activeRole: 'admin', queues: {}, pendingChanges: {}, stores: { 'moa-performance-v1': 'portal_performance' }, client };
  vm.runInNewContext(save, env);
  const old = Array.from({ length: 60 }, (_, i) => ({ id: `old-${i}` }));
  old.forEach(row => database.set(row.id, row));
  const rows = Array.from({ length: 450 }, (_, i) => ({ id: `new-${i}` }));
  const run = () => env.window.persistPortalCollection('moa-performance-v1', JSON.stringify(rows), JSON.stringify(old));
  await assert.rejects(run(), /network failure/);
  await run();
  assert.equal(database.size, 451);
  assert.ok(database.has('unrelated'));
  assert.ok(old.every(row => !database.has(row.id)));
  assert.ok(calls.filter(c => c[0] === 'upsert').every(c => c[1] <= 200));
  assert.ok(calls.filter(c => c[0] === 'delete').every(c => c[1] <= 25));
  const replacement = Array.from({ length: 450 }, (_, i) => ({ id: `replacement-${i}` }));
  failAt = calls.filter(c => c[0] === 'upsert').length + 2;
  await assert.rejects(env.window.persistPortalCollection('moa-performance-v1', JSON.stringify(replacement), JSON.stringify(rows)), /network failure/);
  const edited = [...rows, { id: 'manual' }];
  await env.window.persistPortalCollection('moa-performance-v1', JSON.stringify(edited), JSON.stringify(rows));
  assert.ok(replacement.every(row => !database.has(row.id)));
  assert.ok(rows.every(row => database.has(row.id)));
  assert.ok(database.has('manual'));
});

test('실적 조회는 1,000건을 넘어도 다음 페이지를 불러온다', async () => {
  const html = fs.readFileSync(path.join(root, 'shared-portal.html'), 'utf8');
  const fn = html.match(/^async function fetchPortalRows\(table\).+$/m)[0];
  const rows = Array.from({ length: 2301 }, (_, id) => ({ id }));
  const client = { from: () => ({ select: () => ({ order: () => ({ range: async (start, end) => ({ data: rows.slice(start, end + 1) }) }) }) }) };
  const fetchRows = vm.runInNewContext(`(${fn})`, { client });
  assert.equal((await fetchRows('portal_performance')).length, 2301);
});

if (process.env.PROMOTION_WORKBOOK) {
  test('제공된 실제 엑셀에서 실적과 목표를 읽는다', () => {
    const workbook = xlsx.read(fs.readFileSync(process.env.PROMOTION_WORKBOOK), { type: 'buffer', sheetRows: 10000 });
    const goals = parseGoals(workbook, '2026-12');
    const rows = parseWorkbook(workbook, '2026-12');
    assert.equal(rows.length, 215);
    assert.equal(goals.length, 84);
    assert.ok(goals.filter(g => g.product === '담금주').every(g => g.target === 220 && g.targetUnit === '본'));
    assert.ok(goals.filter(g => g.detail === '톡소다 병').every(g => g.target === 30));
    assert.ok(goals.filter(g => g.detail === '톡소다 캔').every(g => g.target === 12));
  });
}
