(() => {
  'use strict';
  const initialized = new WeakSet();
  const normalize = value => String(value ?? '').replace(/\s+/g,' ').trim().toLocaleLowerCase('ko-KR');
  function cellAt(row, index) {
    let position = 0;
    for (const cell of row.cells) {
      if (index >= position && index < position + cell.colSpan) return cell;
      position += cell.colSpan;
    }
    return null;
  }
  function cellText(cell) {
    if (!cell || cell.classList.contains('admin-column')) return '';
    const values = [...cell.querySelectorAll('input:not([type=hidden]):not([type=checkbox]),select,textarea')].map(control =>
      control.tagName === 'SELECT' ? control.selectedOptions[0]?.textContent : control.value);
    return normalize([cell.textContent, ...values].join(' '));
  }
  function setup(table) {
    if (initialized.has(table) || !table.tHead || !table.tBodies.length ||
        table.closest('#promotionWorkbookPreview,#revenueWorkbookPreview,#dealerWorkbookPreview')) return;
    const wrapper = table.closest('.tablewrap');
    if (!wrapper || wrapper.querySelector('table') !== table) return;
    initialized.add(table);
    const bar = document.createElement('div');
    bar.className = 'list-filter';
    bar.title = '필터는 표시만 변경하며 합계와 달성률은 전체 자료 기준입니다.';
    bar.innerHTML = '<span class="list-filter-title">필터</span><select aria-label="필터할 열"><option value="">전체 항목</option></select><input type="search" aria-label="검색어" placeholder="검색어 입력"><button type="button" class="btn">초기화</button><span class="list-filter-count" role="status"></span>';
    wrapper.before(bar);
    const select = bar.querySelector('select'), input = bar.querySelector('input'), count = bar.querySelector('[role=status]');
    let signature = '';
    function headers() {
      let column = 0;
      const options = [];
      for (const header of table.tHead?.rows[0]?.cells || []) {
        const label = header.textContent.trim();
        if (label && !header.classList.contains('admin-column')) options.push({index:column,label});
        column += header.colSpan;
      }
      const next = JSON.stringify(options);
      if (next === signature) return;
      signature = next;
      const selected = select.value, selectedLabel = select.selectedOptions[0]?.textContent;
      select.replaceChildren(new Option('전체 항목',''));
      for (const item of options) select.add(new Option(item.label,String(item.index)));
      const matching = [...select.options].find(option=>option.value===selected && option.textContent===selectedLabel) ||
        [...select.options].find(option=>option.textContent===selectedLabel);
      select.value = matching?.value || '';
    }
    function apply() {
      headers();
      const query=normalize(input.value), index=select.value===''?null:Number(select.value);
      let total=0, shown=0;
      for (const body of table.tBodies) {
        for (const row of body.rows) {
          if (row.querySelector('td.empty')) { row.hidden=false; continue; }
          total++;
          const text=index==null?[...row.cells].map(cellText).join(' '):cellText(cellAt(row,index));
          row.hidden=Boolean(query)&&!text.includes(query);
          if (!row.hidden) shown++;
        }
        body.dispatchEvent(new CustomEvent('portal-filter-changed',{bubbles:true}));
      }
      count.textContent=query?`${shown} / ${total}건 · 합계는 전체 기준`:'';
    }
    select.addEventListener('change',apply);
    input.addEventListener('input',apply);
    bar.querySelector('button').addEventListener('click',()=>{select.value='';input.value='';apply();});
    table.addEventListener('input',event=>{if (!event.target.closest('.admin-column')) apply()});
    table.addEventListener('change',event=>{if (!event.target.closest('.admin-column')) apply()});
    new MutationObserver(apply).observe(table,{childList:true,subtree:true});
    apply();
  }
  function findTables(root) {
    if (root.nodeType!==Node.ELEMENT_NODE) return;
    if (root.matches('table')) setup(root);
    root.querySelectorAll('table').forEach(setup);
  }
  function setupReports(id) {
    const container=document.getElementById(id);
    if (!container) return;
    const bar=document.createElement('div');
    bar.className='list-filter';
    bar.innerHTML='<span class="list-filter-title">보고서 필터</span><label>기준일 <input type="search" aria-label="보고서 기준일 검색" placeholder="예: 2026-12-15"></label><button type="button" class="btn">초기화</button><span class="list-filter-count" role="status"></span>';
    container.before(bar);
    const input=bar.querySelector('input'),count=bar.querySelector('[role=status]');
    function apply() {
      const query=normalize(input.value),reports=[...container.querySelectorAll(':scope > details[data-bulk-report]')];
      let shown=0;
      for (const report of reports) {
        report.hidden=Boolean(query)&&!normalize(report.querySelector('summary strong')?.textContent).includes(query);
        if (!report.hidden) shown++;
      }
      count.textContent=query?`${shown} / ${reports.length}건`:'';
      container.dispatchEvent(new CustomEvent('portal-filter-changed',{bubbles:true}));
    }
    input.addEventListener('input',apply);
    bar.querySelector('button').addEventListener('click',()=>{input.value='';apply()});
    new MutationObserver(apply).observe(container,{childList:true});
    apply();
  }
  setupReports('revenueWorkbookReports');
  setupReports('dealerWorkbookReports');
  setupReports('revenueManagementReports');
  setupReports('dealerManagementReports');
  findTables(document.body);
  new MutationObserver(records=>{
    for (const record of records) for (const node of record.addedNodes) findTables(node);
  }).observe(document.body,{childList:true,subtree:true});
})();
