const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname,'..','app.html'),'utf8');
const actualFor = source.match(/function actualFor\(goal,rows\)\{[\s\S]*?\n/)[0].trim();
const average = source.match(/function averagePromotionAttainment\(gs,rows\)\{[\s\S]*?\n/)[0].trim();
const calculate = vm.runInNewContext(`(() => {${actualFor};${average};return averagePromotionAttainment})()`);

test('판촉 전체 달성률은 직원별 품목 목표 달성률의 산술 평균이다', () => {
  const goals = [
    {managerName:'가',product:'A',target:10},
    {managerName:'가',product:'B',target:20},
    {managerName:'나',product:'A',target:10}
  ];
  const rows = [
    {managerName:'가',product:'A',quantity:10},
    {managerName:'가',product:'B',quantity:10},
    {managerName:'나',product:'A',quantity:10}
  ];
  const result = calculate(goals,rows);
  assert.equal(result.rate,87.5);
  assert.match(result.note,/직원 2명 개인 평균/);
});

test('목표 없이 실적만 등록된 직원은 0%로 직원 평균에 포함한다', () => {
  const result = calculate(
    [{managerName:'가',product:'A',target:10}],
    [{managerName:'가',product:'A',quantity:10},{managerName:'나',product:'B',quantity:5}]
  );
  assert.equal(result.rate,50);
  assert.match(result.note,/목표 미등록 1명은 0%/);
});

test('해당 월 데이터가 없으면 비율을 만들지 않고, 본 수량이 미확인일 때도 평균을 숨긴다', () => {
  assert.equal(calculate([],[]).rate,null);
  const result = calculate(
    [{managerName:'가',product:'담금주',targetUnit:'본',target:10,goalScopeAll:true}],
    [{managerName:'가',product:'담금주',detail:'5L',quantity:2,quantityBottle:null}]
  );
  assert.equal(result.rate,null);
  assert.match(result.note,/실적 미확인 1명으로 평균 미표시/);
});
