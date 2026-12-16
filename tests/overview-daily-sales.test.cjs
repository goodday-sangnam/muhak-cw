const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname,'..','overview-daily-sales.js'),'utf8');
const code = source.slice(source.indexOf('  const validQuantity'),source.indexOf('  const style ='));
const {buildDailyIndex,compareDays,dailyValue,previousDay,monthTotal,monthlySeries} = vm.runInNewContext(`(()=>{${code};return {buildDailyIndex,compareDays,dailyValue,previousDay,monthTotal,monthlySeries}})()`,{Intl,Date});

test('같은 날 엑셀 보고서를 우선하고 엑셀이 없는 날은 직접 입력을 합산한다',()=>{
  const index = buildDailyIndex([
    {recordType:'revenueWorkbook',date:'2026-12-01',managers:[{name:'김',qtyDaily:25}]},
    {recordType:'revenueDaily',date:'2026-12-01',manager:'김',qty:100},
    {recordType:'revenueDaily',date:'2026-11-30',manager:'김',qty:10},
    {recordType:'revenueDaily',date:'2026-11-30',manager:'김',qty:5}
  ]);
  assert.equal(previousDay('2026-12-01'),'2026-11-30');
  assert.equal(index.get('2026-12-01').source,'엑셀');
  assert.equal(index.get('2026-11-30').source,'직접 입력');
  const row=compareDays(index,'2026-12-01')[0];
  assert.equal(row.now,25);
  assert.equal(row.before,15);
  assert.equal(row.difference,10);
  assert.equal(row.percent,10/15*100);
});

test('미등록과 미확인은 0으로 추정하지 않고 전일이 0이면 증감률을 숨긴다',()=>{
  const index=buildDailyIndex([
    {recordType:'revenueWorkbook',date:'2026-12-01',managers:[{name:'가',qtyDaily:0},{name:'나',qtyDaily:null}]},
    {recordType:'revenueWorkbook',date:'2026-12-02',managers:[{name:'가',qtyDaily:10},{name:'다',qtyDaily:3}]}
  ]);
  const rows=compareDays(index,'2026-12-02');
  const find=name=>rows.find(row=>row.name===name);
  assert.equal(find('가').difference,10);
  assert.equal(find('가').percent,null);
  assert.equal(find('나').difference,null);
  assert.equal(find('다').difference,null);
  assert.equal(dailyValue(index,'2026-12-01','나'),null);
  assert.equal(dailyValue(index,'2026-12-01',''),null);
  assert.equal(dailyValue(index,'2026-12-02',''),13);
  assert.equal(dailyValue(index,'2026-12-03',''),null);
});

test('중복 보고서는 임의로 선택하지 않고 오류를 표시한다',()=>{
  const report={recordType:'revenueWorkbook',date:'2026-12-01',managers:[]};
  assert.throws(()=>buildDailyIndex([report,report]),/중복/);
});

test('직접 입력 중 수량이 미확인이면 담당자 합계와 전체 합계를 숨긴다',()=>{
  const index=buildDailyIndex([
    {recordType:'revenueDaily',date:'2026-12-02',manager:'가',qty:5},
    {recordType:'revenueDaily',date:'2026-12-02',manager:'가',qty:null},
    {recordType:'revenueDaily',date:'2026-12-02',manager:'나',qty:4}
  ]);
  assert.equal(dailyValue(index,'2026-12-02','가'),null);
  assert.equal(dailyValue(index,'2026-12-02','나'),4);
  assert.equal(dailyValue(index,'2026-12-02',''),null);
});

test('월별 그래프는 등록된 일별 수량을 합산해 전월과 비교하고 연도 경계를 처리한다',()=>{
  const index=buildDailyIndex([
    {recordType:'revenueWorkbook',date:'2026-12-01',managers:[{name:'가',qtyDaily:100},{name:'나',qtyDaily:30}]},
    {recordType:'revenueDaily',date:'2026-12-01',manager:'가',qty:900},
    {recordType:'revenueDaily',date:'2026-12-15',manager:'가',qty:20},
    {recordType:'revenueWorkbook',date:'2027-01-05',managers:[{name:'가',qtyDaily:180},{name:'나',qtyDaily:40}]}
  ]);
  const jan=monthlySeries(index,'2027-01','').at(-1);
  assert.equal(jan.total,220);
  assert.equal(jan.days,1);
  assert.equal(jan.difference,70);
  assert.equal(jan.percent,70/150*100);
  const individual=monthlySeries(index,'2027-01','가').at(-1);
  assert.equal(individual.difference,60);
  assert.equal(individual.percent,50);
  assert.equal(monthTotal(index,'2026-11','가').total,null);
});

test('월별 미확인 수량과 전월이 0인 경우 불확실한 합계나 증감률은 표시하지 않는다',()=>{
  const index=buildDailyIndex([
    {recordType:'revenueWorkbook',date:'2026-10-01',managers:[{name:'가',qtyDaily:0}]},
    {recordType:'revenueWorkbook',date:'2026-11-01',managers:[{name:'가',qtyDaily:10}]},
    {recordType:'revenueWorkbook',date:'2026-12-01',managers:[{name:'가',qtyDaily:null}]}
  ]);
  const series=monthlySeries(index,'2026-12','가');
  assert.equal(series.at(-2).difference,10);
  assert.equal(series.at(-2).percent,null);
  assert.equal(series.at(-1).total,null);
  assert.equal(series.at(-1).unknown,1);
  assert.equal(series.at(-1).difference,null);
});
