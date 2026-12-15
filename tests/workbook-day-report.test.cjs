const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'workbook-import.js'), 'utf8');
const code = source.match(/  function renderManagementReports\(kind\) \{[\s\S]*?\n  \}/)[0];

test('각 관리 화면은 선택한 월의 보고서만 최신 날짜부터 표시한다', () => {
  const elements = {
    '#revenueManagementMonth': { value:'2026-12' },
    '#revenueManagementReports': { innerHTML:'' }
  };
  const rows = [
    { id:'previous',recordType:'revenueWorkbook',date:'2026-12-14' },
    { id:'other-kind',recordType:'other',date:'2026-12-15' },
    { id:'current',recordType:'revenueWorkbook',date:'2026-12-15' },
    { id:'other-month',recordType:'revenueWorkbook',date:'2026-11-15' }
  ];
  const env = {
    specs:{ revenue:{ key:'sales',type:'revenueWorkbook',date:'#revDate' } },
    $: selector => elements[selector],
    localStorage:{ getItem:()=>JSON.stringify(rows) },
    reportMarkup:(kind,row,archive)=>`${kind}:${row.id}:${archive}`
  };
  const renderReports = vm.runInNewContext(`(${code.trim()})`,env);
  renderReports('revenue');
  assert.equal(elements['#revenueManagementReports'].innerHTML,'revenue:current:falserevenue:previous:false');
  elements['#revenueManagementMonth'].value = '2026-10';
  renderReports('revenue');
  assert.match(elements['#revenueManagementReports'].innerHTML,/저장된 엑셀 보고서가 없습니다/);
});
