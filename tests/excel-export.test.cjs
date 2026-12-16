const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname,'..','excel-export.js'),'utf8');
const helpers = source.slice(source.indexOf('  function cellText'),source.indexOf('  function labelFor'));
const visibleTableData = vm.runInNewContext(`(() => {${helpers};return visibleTableData})()`);

function cell(text='', options={}) {
  const classes = new Set(options.classes || []);
  return {
    textContent:text, hidden:Boolean(options.hidden), colSpan:options.colSpan||1,
    classList:{contains:name=>classes.has(name)},
    querySelectorAll:()=>options.controls||[],
    cloneNode:()=>({textContent:text,querySelectorAll:()=>[]})
  };
}
function row(cells, hidden=false, empty=false) {
  return {cells,hidden,querySelector:selector=>selector==='td.empty'&&empty?{}:null};
}

test('엑셀 표 데이터는 현재 표시된 행만, 작업/숨김 열은 제외하고 생성한다', () => {
  const table = {
    tHead:{rows:[{cells:[cell('담당자'),cell('매장명'),cell('작업',{classes:['admin-column']}),cell('내부',{hidden:true})]}]},
    tBodies:[{rows:[
      row([cell('김담당'),cell('가게 A'),cell('수정 삭제'),cell('secret')]),
      row([cell('이담당'),cell('가게 B'),cell('수정 삭제'),cell('secret')],true),
      row([cell(''),cell(''),cell(''),cell('')],false,true)
    ]}]
  };
  assert.deepEqual(JSON.parse(JSON.stringify(visibleTableData(table))),[
    ['담당자','매장명'],
    ['김담당','가게 A']
  ]);
});

test('표의 편집 입력값과 선택값을 엑셀용 셀 값에 반영한다', () => {
  const selected = {tagName:'SELECT',selectedOptions:[{textContent:'협의'}]};
  const input = {tagName:'INPUT',value:'2026-12-16'};
  const table = {
    tHead:{rows:[{cells:[cell('일자'),cell('상태')]}]},
    tBodies:[{rows:[row([
      cell('',{controls:[input]}),
      cell('',{controls:[selected]})
    ])]}]
  };
  assert.deepEqual(JSON.parse(JSON.stringify(visibleTableData(table))),[
    ['일자','상태'],
    ['2026-12-16','협의']
  ]);
});
