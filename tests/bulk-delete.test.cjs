const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'shared-portal.html'), 'utf8');
const deleteFunction = source.match(/^window\.portalDeleteRecords=async.+$/m)[0];

function setup(initial, role = 'admin') {
  const key = 'moa-annual-sales-v1';
  const db = new Map(initial.map(row => [row.id, row]));
  let local = JSON.stringify(initial), deleteCalls = 0, failAt = 0;
  const client = {
    from() {
      return {
        select() {
          const filters = {};
          const query = {
            in(name, ids) { filters[name] = ids; return query; },
            async limit() {
              return { data: [...db.values()].filter(row =>
                filters['data->>recordType'].includes(row.recordType) &&
                filters['data->>accountId'].includes(row.accountId)).slice(0, 1) };
            }
          };
          return query;
        },
        delete() {
          return { in(_, ids) { return { async select() {
            deleteCalls++;
            if (deleteCalls === failAt) return { error: { message:'network failure' } };
            const deleted = [];
            for (const id of ids) if (db.delete(id)) deleted.push({ id });
            return { data:deleted };
          } }; } };
        }
      };
    }
  };
  const env = {
    window:{ portalSaveStatusPending() {}, portalSaveStatus() {} },
    activeRole:role, stores:{ [key]:'portal_annual_sales' }, queues:{}, pendingChanges:{}, client,
    localStorage:{ getItem:()=>local, setItem:(_, value)=>{ local=value; } },
    setSyncStatus() {}
  };
  vm.runInNewContext(deleteFunction, env);
  return { key, db, env, local:()=>JSON.parse(local), failOn:n=>{failAt=n;} };
}

test('선택한 ID만 삭제하고 다른 월과 다른 종류 자료는 보존한다', async () => {
  const rows = [{id:'visible-1'}, {id:'visible-2'}, {id:'other-month'}, {id:'other-type'}];
  const t = setup(rows);
  await t.env.window.portalDeleteRecords(t.key, ['visible-1','visible-1']);
  assert.deepEqual(t.local().map(row=>row.id), ['visible-2','other-month','other-type']);
  assert.deepEqual([...t.db.keys()], ['visible-2','other-month','other-type']);
});

test('다른 월을 포함한 연결 목표나 실적이 있는 거래처는 삭제하지 않는다', async () => {
  const rows = [
    {id:'account',recordType:'primaryDealer'},
    {id:'goal',recordType:'primaryDealerGoal',accountId:'account',month:'2025-01'},
    {id:'other',recordType:'secondaryDealer'}
  ];
  const t = setup(rows);
  await assert.rejects(t.env.window.portalDeleteRecords(t.key, ['account'], true), /연결된 월 목표/);
  assert.deepEqual(t.local(), rows);
  assert.equal(t.db.size, 3);
});

test('여러 요청 중 실패하면 부분 삭제 가능성을 알리고 로컬 자료는 유지한다', async () => {
  const rows = Array.from({length:30}, (_, i)=>({id:`row-${i}`}));
  const t = setup(rows);
  t.failOn(2);
  await assert.rejects(t.env.window.portalDeleteRecords(t.key, rows.map(row=>row.id)), /일부 자료가 삭제되었을 수 있습니다/);
  assert.deepEqual(t.local(), rows);
  assert.equal(t.db.size, 5);
});

test('조회자는 삭제할 수 없다', async () => {
  const t = setup([{id:'row'}], 'viewer');
  await assert.rejects(t.env.window.portalDeleteRecords(t.key, ['row']), /삭제 권한/);
  assert.equal(t.db.size, 1);
});
