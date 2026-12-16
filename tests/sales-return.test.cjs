const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'sales-return-import.js'),'utf8');
const parserSource=source.match(/  function parseWorkbook\(workbook\) \{[\s\S]*?\n  \}/)[0];
const XLSX=require('../vendor/xlsx-0.20.3.min.js');
const parseWorkbook=vm.runInNewContext(`(${parserSource.trim()})`,{XLSX});
const summarySource=source.match(/  function summarizeReturns\(rows, sales\) \{[\s\S]*?\n  \}/)[0];
const summarizeReturns=vm.runInNewContext(`(${summarySource.trim()})`,{
  format:value=>Number(value).toLocaleString('ko-KR')
});

test('영업매니저 달성률은 담당자별 회수량 합계를 판매량 합계로 나눈다',()=>{
  const rows=[{managerName:'A',recoveredQuantity:100},{managerName:'B',recoveredQuantity:30}];
  const summary=summarizeReturns(rows,new Map([['A',50],['B',150]]));
  assert.equal(summary.rate,65);
  assert.equal(summary.note,'회수 130본 / 판매 200본');
});

test('회수 또는 판매 자료가 누락되거나 판매량 합계가 0이면 달성률을 표시하지 않는다',()=>{
  const rows=[{managerName:'A',recoveredQuantity:10},{managerName:'B',recoveredQuantity:0}];
  assert.equal(summarizeReturns([],new Map()).rate,null);
  assert.equal(summarizeReturns(rows,new Map([['A',20]])).rate,null);
  assert.equal(summarizeReturns(rows,new Map([['A',20],['B',null]])).rate,null);
  assert.equal(summarizeReturns(rows,new Map([['A',20],['B',0],['C',30]])).rate,null);
  assert.equal(summarizeReturns(rows,new Map([['A',0],['B',0]])).rate,null);
  assert.equal(summarizeReturns(rows,new Map([['A',20],['B',0]])).rate,50);
});

test('회수 표는 TOTAL·소계·다른 용기를 제외하고 360ml 유리병만 합산한다',()=>{
  const rows=[
    ['담당자','품명','품목소분류','용기반환용도','수량'],
    ['매니저A','TOTAL','','',999],
    ['매니저A','360ml 녹색 유리병','유리병','가정용',10],
    ['매니저A','360ml 녹색 유리병','유리병','유흥용',20],
    ['매니저A','360ml 녹색 유리병 소계','유리병','',30],
    ['매니저A','360ml 투명 유리병','유리병','가정용',5],
    ['매니저A','파렛트','파렛트','유흥용',100],
    ['매니저A','360ml P-BOX(무학)','P-Box','유흥용',80],
    ['매니저B','TOTAL','','',0]
  ];
  const managers=parseWorkbook({Sheets:{Sheet1:XLSX.utils.aoa_to_sheet(rows)},SheetNames:['Sheet1']});
  assert.deepEqual(JSON.parse(JSON.stringify(managers)),[
    {managerName:'매니저A',greenBottle:30,clearBottle:5,recoveredQuantity:35},
    {managerName:'매니저B',greenBottle:0,clearBottle:0,recoveredQuantity:0}
  ]);
});

test('제공된 회수입고 엑셀에서 담당자별 유리병 회수량을 읽는다',{
  skip:!process.env.SALES_RETURN_WORKBOOK
},()=>{
  const workbook=XLSX.read(fs.readFileSync(process.env.SALES_RETURN_WORKBOOK),{type:'buffer',sheetRows:10000});
  const managers=parseWorkbook(workbook);
  const find=name=>managers.find(row=>row.managerName===name);
  assert.deepEqual(JSON.parse(JSON.stringify(
    managers.map(row=>[row.managerName,row.greenBottle,row.clearBottle,row.recoveredQuantity]),
  )),[['우정원',636962,0,636962],['육진원',239290,21000,260290],['이성수',0,0,0]]);
  assert.equal(find('육진원').recoveredQuantity,260290);
});

test('파일 선택 시 자동으로 미리보고, 읽는 중 조회 월을 바꾸면 결과를 버린다',async()=>{
  const elements=new Map();
  function element(selector){
    if(!elements.has(selector)) elements.set(selector,{
      value:'',files:[],hidden:false,innerHTML:'',textContent:'',listeners:{},
      addEventListener(type,handler){this.listeners[type]=handler},
      querySelector:element,querySelectorAll(){return[]},insertAdjacentHTML(){}
    });
    return elements.get(selector);
  }
  const workbook={Sheets:{Sheet1:XLSX.utils.aoa_to_sheet([
    ['담당자','품명','품목소분류','용기반환용도','수량'],
    ['매니저A','360ml 녹색 유리병','유리병','가정용',10]
  ])},SheetNames:['Sheet1']};
  const context={
    document:{querySelector:element},
    sessionStorage:{getItem:()=> 'admin'},
    localStorage:{getItem:()=>null},
    window:{addEventListener(){}},
    XLSX:{...XLSX,read:()=>workbook},Map,Number,String,JSON
  };
  context.window.XLSX=context.XLSX;
  element('#performanceMonth').value='2026-12';
  vm.runInNewContext(source,context);
  const file=element('#salesReturnFile'),save=element('#salesReturnSave');
  file.files=[{name:'회수.xlsx',size:10,arrayBuffer:async()=>new ArrayBuffer(0)}];
  await file.listeners.change();
  assert.equal(save.hidden,false);
  assert.match(element('#salesReturnPreview').innerHTML,/2026-12.*매니저A/s);

  let finish;
  file.files=[{name:'회수.xlsx',size:10,arrayBuffer:()=>new Promise(resolve=>{finish=resolve})}];
  const reading=file.listeners.change();
  element('#performanceMonth').value='2027-01';
  element('#performanceMonth').listeners.change();
  finish(new ArrayBuffer(0));
  await reading;
  assert.equal(save.hidden,true);
  assert.equal(element('#salesReturnPreview').innerHTML,'');
});
