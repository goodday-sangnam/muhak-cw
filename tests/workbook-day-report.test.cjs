const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'workbook-import.js'), 'utf8');
const code = source.match(/  function renderDay\(kind\) \{[\s\S]*?\n  \}/)[0];

test('각 관리 화면은 선택한 날짜와 보고서 종류가 일치하는 자료만 표시한다', () => {
  const elements = {
    '#revDate': { value:'2026-12-15' },
    '#revenueWorkbookDayReport': { innerHTML:'' }
  };
  const rows = [
    { id:'previous',recordType:'revenueWorkbook',date:'2026-12-14' },
    { id:'other-kind',recordType:'other',date:'2026-12-15' },
    { id:'current',recordType:'revenueWorkbook',date:'2026-12-15' }
  ];
  const env = {
    specs:{ revenue:{ key:'sales',type:'revenueWorkbook',date:'#revDate' } },
    $: selector => elements[selector],
    localStorage:{ getItem:()=>JSON.stringify(rows) },
    reportMarkup:(kind,row,archive)=>`${kind}:${row.id}:${archive}`
  };
  const renderDay = vm.runInNewContext(`(${code.trim()})`,env);
  renderDay('revenue');
  assert.equal(elements['#revenueWorkbookDayReport'].innerHTML,'revenue:current:false');
  elements['#revDate'].value = '2026-12-16';
  renderDay('revenue');
  assert.match(elements['#revenueWorkbookDayReport'].innerHTML,/저장된 엑셀 보고서가 없습니다/);
});
