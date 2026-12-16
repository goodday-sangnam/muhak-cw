(() => {
  'use strict';
  const initialized = new WeakSet();
  const excluded = '#promotionWorkbookPreview,#revenueWorkbookPreview,#dealerWorkbookPreview,#retailPreview,#salesReturnPreview';

  function cellText(cell) {
    if (!cell) return '';
    const values = [...cell.querySelectorAll('input:not([type=hidden]):not([type=checkbox]),select,textarea')]
      .map(control => control.tagName === 'SELECT' ? control.selectedOptions[0]?.textContent : control.value);
    const clone = cell.cloneNode(true);
    clone.querySelectorAll('button,.bulk-row-check,input,select,textarea').forEach(control => control.remove());
    const content = String(clone.textContent || '').replace(/\s+/g,' ').trim();
    return [...new Set([content,...values.map(value=>String(value??'').trim()).filter(Boolean)])].join(' ').trim();
  }
  function visibleTableData(table) {
    const header = table.tHead?.rows[0];
    if (!header || !table.tBodies.length) return [];
    const columns = [];
    let position = 0;
    for (const cell of header.cells) {
      if (!cell.hidden && !cell.classList.contains('admin-column')) {
        columns.push({index:position,label:cellText(cell)});
      }
      position += cell.colSpan || 1;
    }
    if (!columns.length) return [];
    const result = [columns.map(column=>column.label)];
    for (const body of table.tBodies) {
      for (const row of body.rows) {
        if (row.hidden || row.querySelector('td.empty')) continue;
        const cells = [];
        let columnPosition = 0;
        for (const cell of row.cells) {
          const span = cell.colSpan || 1;
          for (const column of columns) {
            if (column.index >= columnPosition && column.index < columnPosition + span) cells.push(cellText(cell));
          }
          columnPosition += span;
        }
        if (cells.some(Boolean)) result.push(cells);
      }
    }
    return result;
  }
  function labelFor(table) {
    const panel = table.closest('.panel');
    const heading = panel?.querySelector('.tablehead h2,.section-head h2,h2');
    return String(heading?.textContent || '자료').replace(/\s+/g,' ').trim();
  }
  function fileName(table) {
    const period = document.querySelector('#performanceMonth')?.value ||
      document.querySelector('#overviewMonth')?.value ||
      document.querySelector('#dealerYearFilter')?.value ||
      new Date().toISOString().slice(0,10);
    const label = labelFor(table).replace(/[\\/:*?"<>|]/g,'-').replace(/\s+/g,'_').slice(0,60) || '자료';
    return `${label}_${period}.xlsx`;
  }
  function setup(table) {
    if (initialized.has(table) || !table.tHead || !table.tBodies.length || table.closest(excluded)) return;
    const wrapper = table.closest('.tablewrap');
    if (!wrapper || wrapper.querySelector('table') !== table) return;
    initialized.add(table);
    const toolbar = document.createElement('div');
    toolbar.className = 'table-export-toolbar';
    toolbar.style.cssText = 'display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:8px 18px';
    toolbar.innerHTML = '<button class="btn" type="button" data-export-xlsx>엑셀 다운로드</button><span class="status" role="status"></span>';
    wrapper.before(toolbar);
    toolbar.querySelector('[data-export-xlsx]').addEventListener('click',() => {
      const status = toolbar.querySelector('[role=status]');
      try {
        const rows = visibleTableData(table);
        if (rows.length < 2) {
          status.textContent = '다운로드할 표시 자료가 없습니다.';
          return;
        }
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet(rows),labelFor(table).slice(0,31) || '자료');
        XLSX.writeFile(workbook,fileName(table));
        status.textContent = `${rows.length-1}건을 다운로드했습니다.`;
      } catch (error) {
        status.textContent = '다운로드 실패: ' + error.message;
      }
    });
  }
  function findTables(root) {
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    if (root.matches('table')) setup(root);
    root.querySelectorAll('table').forEach(setup);
  }
  findTables(document.body);
  new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) findTables(node);
  }).observe(document.body,{childList:true,subtree:true});
})();
