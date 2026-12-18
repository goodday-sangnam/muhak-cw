const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const xlsx = require('../vendor/xlsx-0.20.3.min.js');
const {roster,monthly,parseWorkbook} = require('../market-drinking.js');

test('명단은 선택한 월의 판촉 목표와 실적만 사용하고 진영진을 포함한다',()=>{
  assert.deepEqual(roster([
    {recordType:'salesGoal',managerType:'판촉매니저',month:'2026-12',managerName:'김가을'},
    {managerType:'판촉매니저',date:'2026-12-01',managerName:'정현두'},
    {managerType:'영업매니저',date:'2026-12-01',managerName:'이영주'},
    {managerType:'판촉매니저',date:'2026-11-01',managerName:'박현선'}
  ],'2026-12'),['김가을','정현두','진영진']);
});

test('월별 음용비는 행별 비율의 평균이 아닌 테이블 수 합계의 비율이다',()=>{
  const rows=[
    {date:'2026-03-01',area:'상남동 A',total:100,muhak:50},
    {date:'2026-03-02',area:'상남동 A',total:10,muhak:10},
    {date:'2026-03-01',area:'상남동 B',total:20,muhak:0},
    {date:'2026-04-01',area:'상남동 A',total:0,muhak:0}
  ];
  assert.equal(monthly(rows,'상남동 A','2026-03').rate,60/110*100);
  assert.equal(monthly(rows,'상남동 A','2026-04').rate,null);
  assert.equal(monthly(rows,'상남동 A','2026-05'),null);
  assert.equal(monthly(rows,'__all__','2026-03').rate,60/130*100);
});

test('엑셀은 허용된 담당자와 중복 상권 행을 보존하고 잘못된 행을 알려준다',()=>{
  const head=Array(31).fill(null), row=(manager,year,day,values)=>{
    const r=Array(31).fill(null);r[0]=year;r[1]=1;r[2]=day;r[4]='창원';r[5]=manager;r[8]='상남동 A';
    r[10]=values.reduce((a,b)=>a+b,0);values.forEach((v,i)=>r[17+i]=v);return r;
  };
  const data=Array.from({length:12},()=>head.slice());
  data.push(row('진영진',2026,1,[3,2,0,0,0,5]),row('진영진',2026,1,[2,0,0,0,0,3]),row('다른사람',2026,1,[1]),row('진영진',26,2,[1]));
  const w=xlsx.utils.book_new();xlsx.utils.book_append_sheet(w,xlsx.utils.aoa_to_sheet(data),'일별 DB');
  const result=parseWorkbook(w,['진영진'],xlsx);
  assert.equal(result.rows.length,2);assert.equal(result.excluded,1);assert.equal(result.warnings.length,1);
  assert.equal(result.rows[0].muhak,5);assert.equal(result.rows[0].total,10);
  assert.match(result.warnings[0],/연도/);
});

test('공유 저장은 관리자만 허용하고 직접 입력 삭제만 허용한다',async()=>{
  const bridge=fs.readFileSync(path.join(__dirname,'..','shared-portal.html'),'utf8');
  const line=prefix=>bridge.split('\n').find(value=>value.startsWith(prefix));
  const window={};
  const context={window,activeRole:'viewer',client:{from(){throw Error('호출되면 안 됨')}}};
  vm.runInNewContext([line('window.portalMarketSave='),line('window.portalMarketDelete=')].join('\n'),context);
  await assert.rejects(window.portalMarketSave([{id:'market-manual:1'}]),/관리자/);
  await assert.rejects(window.portalMarketDelete('market-manual:1'),/관리자/);
  context.activeRole='admin';
  await assert.rejects(window.portalMarketDelete('market-workbook:2026-12'),/관리자/);
});

test('실제 첨부 파일에서 진영진만 읽는다',{skip:!fs.existsSync('/root/.copilot/uploads/2026-12-18-530da655/26_26.12.17.xlsx')},()=>{
  const file=fs.readFileSync('/root/.copilot/uploads/2026-12-18-530da655/26_26.12.17.xlsx');
  const parsed=parseWorkbook(xlsx.read(file,{type:'buffer'}),['진영진'],xlsx);
  assert.equal(parsed.rows.length,141);
  assert.ok(parsed.rows.every(row=>!/대판팀|행사팀/.test(row.area)));
  assert.ok(parsed.rows.every(row=>row.manager==='진영진'));
  assert.equal(parsed.rows[0].total,136);
  assert.equal(parsed.rows[0].muhak,62);
});
