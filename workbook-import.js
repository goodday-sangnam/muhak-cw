(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number = value => value == null ? '-' : Number(value).toLocaleString('ko-KR', {maximumFractionDigits:2});
  const specs = {
    revenue: {key:'moa-product-sales-v1', type:'revenueWorkbook', sheet:'카톡보고', date:'#revDate', page:'#revAdmin', event:'revenue-data-changed'},
    dealer: {key:'moa-annual-sales-v1', type:'primaryDealerWorkbook', sheet:'창원', date:'#pdDate', page:'#pdAdmin', event:'dealer-data-changed'}
  };
  const cell = (sheet, address) => sheet[address];
  const value = (sheet, address) => cell(sheet, address)?.v;
  const text = (sheet, address) => String(value(sheet, address) ?? '').trim();
  function numeric(sheet, address, divisor = 1, allowError = false) {
    const c = cell(sheet, address);
    if (!c) return null;
    if (c.t === 'e' && allowError && c.v === 7) return null;
    if (c.t === 'e' || (c.f && (c.t === 'z' || c.v == null))) throw new Error(`${address} 셀에 오류 또는 계산되지 않은 수식이 있습니다. 엑셀에서 계산 후 저장해 주세요.`);
    if (c.v == null || c.v === '') return null;
    if (typeof c.v !== 'number' || !Number.isFinite(c.v)) throw new Error(`${address} 셀의 숫자를 확인해 주세요.`);
    return c.v / divisor;
  }
  function requireText(sheet, address, expected) {
    if (!text(sheet, address).includes(expected)) throw new Error(`${address} 셀이 예상 양식과 다릅니다. 제공된 원본 엑셀 양식을 사용해 주세요.`);
  }
  function parseRevenue(sheet, date) {
    requireText(sheet, 'C2', '창원지점');
    requireText(sheet, 'C7', '지점 품목별 판매현황');
    requireText(sheet, 'C66', '담당자별');
    if (parseInt(text(sheet,'C5'),10) !== Number(date.slice(5,7))) throw new Error('엑셀의 월과 선택한 기준일의 월이 다릅니다.');
    const work = [{elapsed:numeric(sheet,'D5'),workdays:numeric(sheet,'E5'),orders:numeric(sheet,'G5')}];
    const products = [];
    let group = '';
    for (let r=10; r<=59; r++) {
      if (text(sheet,`C${r}`)) group = text(sheet,`C${r}`);
      if (r === 56) group = '블루문';
      const product = text(sheet,`F${r}`) || text(sheet,`D${r}`) || ([43,44].includes(r) ? group : '');
      if (!product) continue;
      products.push({group,product,netGoal:numeric(sheet,`G${r}`,1000),netDaily:numeric(sheet,`H${r}`,1000),netTotal:numeric(sheet,`I${r}`,1000),qtyGoal:numeric(sheet,`K${r}`),qtyDaily:numeric(sheet,`L${r}`),qtyTotal:numeric(sheet,`M${r}`)});
    }
    const branch = [{name:'창원지점',netGoal:numeric(sheet,'E64',1000),netTotal:numeric(sheet,'F64',1000),netDaily:numeric(sheet,'I64',1000),qtyGoal:numeric(sheet,'K64'),qtyTotal:numeric(sheet,'L64'),qtyDaily:numeric(sheet,'O64')}];
    const managers = [];
    for (let r=69; r<=90; r++) {
      const name = text(sheet,`C${r}`);
      if (!name) break;
      managers.push({name,netGoal:numeric(sheet,`D${r}`,1000),netTotal:numeric(sheet,`E${r}`,1000),netDaily:numeric(sheet,`H${r}`,1000),qtyGoal:numeric(sheet,`K${r}`),qtyTotal:numeric(sheet,`L${r}`),qtyDaily:numeric(sheet,`O${r}`)});
    }
    if (!products.length || !managers.length) throw new Error('품목 또는 담당자 자료를 찾지 못했습니다.');
    return {work,products,branch,managers};
  }
  function parseDealer(sheet, date) {
    requireText(sheet, 'B1', '창원지점');
    requireText(sheet, 'D5', '거래선');
    requireText(sheet, 'E5', '목표');
    const year = text(sheet,'B1').match(/(20\d{2})년/);
    if (!year || year[1] !== date.slice(0,4)) throw new Error('엑셀의 연도와 선택한 기준일의 연도가 다릅니다.');
    const work = [{elapsed:numeric(sheet,'B4'),workdays:numeric(sheet,'C4')}];
    const columns = [];
    for (let c=5; c<=40; c++) {
      const address = XLSX.utils.encode_cell({r:4,c:c-1}), raw = value(sheet,address);
      if (raw == null || raw === '') continue;
      if (raw instanceof Date) {
        const iso = raw.toISOString().slice(0,10);
        if (iso.slice(0,7) !== date.slice(0,7)) throw new Error('엑셀의 일별 자료와 선택한 기준일의 월이 다릅니다.');
        columns.push({field:'c'+c,label:iso.slice(5).replace('-','/'),column:c});
      } else {
        const label = String(raw).trim();
        if (label === '진도율') continue;
        if (!/^(거래처별 목표|\d+월|\d+주차|합계)$/.test(label)) throw new Error(`${address} 열 제목이 예상 양식과 다릅니다.`);
        columns.push({field:'c'+c,label,column:c});
      }
    }
    if (!columns.some(c=>c.label === Number(date.slice(5,7))+'월') || !columns.some(c=>c.label.includes('/'))) throw new Error('월별 또는 일별 열을 찾을 수 없습니다.');
    const entries = [];
    let region = '', manager = '';
    for (let r=6; r<=100; r++) {
      const area = text(sheet,`B${r}`), person = text(sheet,`C${r}`), name = text(sheet,`D${r}`);
      if (area && !area.includes('지점합계')) region = area.replace(/\s+/g,' ');
      if (person) manager = person;
      if (!name && !area.includes('지점합계')) continue;
      const entry = {region:area.includes('지점합계')?'':region,manager:area.includes('지점합계')?'':manager,name:name || area};
      for (const col of columns) entry[col.field] = numeric(sheet, XLSX.utils.encode_cell({r:r-1,c:col.column-1}));
      entries.push(entry);
      if (area.includes('지점합계')) break;
    }
    if (!entries.length || !entries.some(row=>row.name.includes('지점합계'))) throw new Error('거래처 자료 또는 지점합계를 찾지 못했습니다.');
    return {work,columns,entries};
  }
  const workColumns = [{field:'elapsed',label:'누적 근무일수',numeric:true},{field:'workdays',label:'총 영업일수',numeric:true}];
  const salesColumns = [{field:'netGoal',label:'순매출 목표 (천원)',numeric:true},{field:'netDaily',label:'일일 순매출 (천원)',numeric:true},{field:'netTotal',label:'누적 순매출 (천원)',numeric:true},{field:'qtyGoal',label:'판매 목표 (본)',numeric:true},{field:'qtyDaily',label:'일일 판매 (본)',numeric:true},{field:'qtyTotal',label:'누적 판매 (본)',numeric:true}];
  const nameColumn = {field:'name',label:'이름'};
  function tables(kind, data) {
    if (kind === 'revenue') return [
      {label:'영업일수',rows:data.work,columns:[...workColumns,{field:'orders',label:'명일 사전발주 (본)',numeric:true}]},
      {label:'품목별 현황',rows:data.products,columns:[{field:'group',label:'구분'},{field:'product',label:'품목'},...salesColumns]},
      {label:'지점 현황',rows:data.branch,columns:[nameColumn,...salesColumns]},
      {label:'담당자 현황',rows:data.managers,columns:[nameColumn,...salesColumns]}
    ];
    return [
      {label:'영업일수',rows:data.work,columns:workColumns},
      {label:'거래처 현황',rows:data.entries,columns:[{field:'region',label:'지역'},{field:'manager',label:'담당자'},{field:'name',label:'거래처'},...data.columns.map(c=>({field:c.field,label:c.label,numeric:true}))]}
    ];
  }
  function preview(kind, data, container) {
    container.innerHTML = tables(kind,data).map((table,ti)=>`<h3>${escape(table.label)}</h3><div class="tablewrap"><table><thead><tr>${table.columns.map(c=>`<th>${escape(c.label)}</th>`).join('')}</tr></thead><tbody>${table.rows.map((row,ri)=>`<tr>${table.columns.map((col,ci)=>`<td><input aria-label="${escape(table.label+' '+(ri+1)+'행 '+col.label)}" data-table="${ti}" data-row="${ri}" data-column="${ci}" type="${col.numeric?'number':'text'}" ${col.numeric?'step="any"':''} value="${escape(row[col.field] ?? '')}" style="min-width:${col.numeric?'95':'110'}px"></td>`).join('')}</tr>`).join('')}</tbody></table></div>`).join('');
  }
  function readPreview(kind, data, container) {
    const all = tables(kind,data);
    for (const input of container.querySelectorAll('input')) {
      const table = all[Number(input.dataset.table)], col = table.columns[Number(input.dataset.column)];
      const raw = input.value.trim();
      if (!col.numeric && !raw && col.field !== 'region' && col.field !== 'manager') throw new Error(`${table.label}의 ${col.label}을 입력해 주세요.`);
      if (col.numeric && raw && !Number.isFinite(Number(raw))) throw new Error(`${table.label}의 ${col.label}에 올바른 숫자를 입력해 주세요.`);
      table.rows[Number(input.dataset.row)][col.field] = col.numeric ? (raw === '' ? null : Number(raw)) : raw;
    }
  }
  function reportMarkup(kind, data, archive = true) {
    return `<details class="panel" ${archive?`data-bulk-report="${escape(data.id)}"`:''} open><summary><strong>${escape(data.date)} 엑셀 보고서</strong></summary>${tables(kind,data).map(table=>`<h3>${escape(table.label)}</h3><div class="tablewrap"><table><thead><tr>${table.columns.map(c=>`<th>${escape(c.label)}</th>`).join('')}</tr></thead><tbody>${table.rows.map(row=>`<tr>${table.columns.map(col=>`<td class="${col.numeric?'num':''}">${escape(col.numeric?number(row[col.field]):row[col.field])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`).join('')}</details>`;
  }
  function renderArchive(kind) {
    const spec = specs[kind], month = $(`#${kind}WorkbookMonth`).value;
    const rows = JSON.parse(localStorage.getItem(spec.key) || '[]');
    const reports = rows.filter(row=>row.recordType===spec.type && row.date?.startsWith(month+'-')).sort((a,b)=>b.date.localeCompare(a.date));
    const area = $(`#${kind}WorkbookReports`);
    area.innerHTML = reports.length ? reports.map(row=>reportMarkup(kind,row)).join('') : '<p class="empty">선택한 월에 저장된 엑셀 보고서가 없습니다.</p>';
  }
  function renderManagementReports(kind) {
    const spec = specs[kind], month = $(`#${kind}ManagementMonth`).value;
    const rows = JSON.parse(localStorage.getItem(spec.key) || '[]');
    const reports = rows.filter(row=>row.recordType===spec.type && row.date?.startsWith(month+'-')).sort((a,b)=>b.date.localeCompare(a.date));
    $(`#${kind}ManagementReports`).innerHTML = reports.length ? reports.map(row=>reportMarkup(kind,row,false)).join('') : '<p class="empty">선택한 월에 저장된 엑셀 보고서가 없습니다.</p>';
  }
  function setup(kind) {
    const spec = specs[kind], host = $(spec.page);
    const overview = $('#page-overview');
    overview.insertAdjacentHTML('beforeend',`<section class="panel"><div class="tablehead"><div><h2>${kind==='revenue'?'매출 관리':'1차 거래처 관리'} 월별 엑셀 보고서</h2><div class="panel-sub">같은 달에 저장한 보고서를 날짜별로 모두 표시합니다. 누계 보고서는 합산하지 않습니다.</div></div><label>조회 월<input type="month" id="${kind}WorkbookMonth"></label></div><div id="${kind}WorkbookReports"></div></section>`);
    $(spec.date).closest('.panel').insertAdjacentHTML('afterend',`<section class="panel"><div class="tablehead"><div><h2>월별 엑셀 실적</h2><div class="panel-sub">선택한 월에 등록된 날짜별 보고서를 표시합니다. 삭제는 종합 현황에서 할 수 있습니다.</div></div><label>조회 월<input type="month" id="${kind}ManagementMonth"></label></div><div id="${kind}ManagementReports"></div></section>`);
    host.insertAdjacentHTML('afterbegin',`<section class="panel"><h2>엑셀로 자동 입력</h2><p class="panel-sub">엑셀의 실제 보고 기준일에 맞게 날짜를 지정하세요. 미리보기에서 수정한 후 저장합니다. 같은 기준일의 이전 엑셀 자료만 교체하며 직접 입력한 자료는 보관합니다. 합계와 상세 값은 각각 원본대로 저장되므로 수정 시 관련 합계도 확인해 주세요.</p><label>엑셀 보고 기준일<input type="date" id="${kind}WorkbookDate" required></label><label>엑셀 파일 (.xlsx)<input type="file" id="${kind}WorkbookFile" accept=".xlsx"></label><div class="actions"><button type="button" class="btn" id="${kind}WorkbookRead">미리보기</button><button type="button" class="btn primary" id="${kind}WorkbookSave" hidden>확인 후 저장</button></div><div class="status" id="${kind}WorkbookStatus" role="status"></div><div id="${kind}WorkbookPreview"></div></section>`);
    const file = $(`#${kind}WorkbookFile`), status = $(`#${kind}WorkbookStatus`), save = $(`#${kind}WorkbookSave`), previewArea = $(`#${kind}WorkbookPreview`);
    const dateInput = $(`#${kind}WorkbookDate`), monthInput = $(`#${kind}WorkbookMonth`), managementMonth = $(`#${kind}ManagementMonth`);
    dateInput.value = $(spec.date).value;
    monthInput.value = $(spec.date).value.slice(0,7);
    const savedMonths = JSON.parse(localStorage.getItem(spec.key) || '[]').filter(row=>row.recordType===spec.type&&/^\d{4}-\d{2}-\d{2}$/.test(row.date||'')).map(row=>row.date.slice(0,7)).sort().reverse();
    managementMonth.value = savedMonths.includes(monthInput.value) ? monthInput.value : savedMonths[0] || monthInput.value;
    let draft = null;
    function clear() { draft=null; save.hidden=true; previewArea.innerHTML=''; status.textContent=''; }
    file.addEventListener('change',clear);
    dateInput.addEventListener('change',clear);
    managementMonth.addEventListener('change',()=>renderManagementReports(kind));
    monthInput.addEventListener('change',()=>renderArchive(kind));
    $(`#${kind}WorkbookRead`).addEventListener('click',async()=>{
      clear();
      try {
        if (!file.files.length || !/\.xlsx$/i.test(file.files[0].name)) throw new Error('.xlsx 엑셀 파일을 선택해 주세요.');
        if (file.files[0].size > 25*1024*1024) throw new Error('파일 크기는 25MB 이하여야 합니다.');
        const date = dateInput.value;
        if (!date) throw new Error('먼저 조회 기준일을 선택해 주세요.');
        if (!window.XLSX) throw new Error('엑셀 처리 프로그램을 불러오지 못했습니다. 새로고침해 주세요.');
        status.textContent='엑셀을 읽고 있습니다…';
        await new Promise(resolve=>setTimeout(resolve,0));
        const workbook = XLSX.read(await file.files[0].arrayBuffer(),{type:'array',sheets:spec.sheet,sheetRows:100,cellDates:true,sheetStubs:true});
        const sheet = workbook.Sheets[spec.sheet];
        if (!sheet) throw new Error(`'${spec.sheet}' 시트를 찾지 못했습니다. 올바른 엑셀 파일을 선택해 주세요.`);
        const data = kind==='revenue'?parseRevenue(sheet,date):parseDealer(sheet,date);
        draft = {id:spec.type+'-'+date,recordType:spec.type,date,...data};
        preview(kind,draft,previewArea); save.hidden=false;
        status.textContent=`${date} 기준 자료입니다. 엑셀의 실제 보고 기준일과 아래 내용을 확인·수정한 후 저장하세요.`;
      } catch(error) { status.textContent='읽기 실패: '+error.message; }
    });
    save.addEventListener('click',async()=>{
      if (!draft || sessionStorage.getItem('moa-role')!=='admin') return;
      try {
        readPreview(kind,draft,previewArea);
        if (!window.parent.portalSaveImport) throw new Error('공유 포털에 로그인한 뒤 다시 시도해 주세요.');
        save.disabled=true; status.textContent='클라우드에 저장 중…';
        await window.parent.portalSaveImport(spec.key,draft);
        status.textContent=`${draft.date} 엑셀 자료를 저장했습니다.`;
        monthInput.value=draft.date.slice(0,7);
        managementMonth.value=draft.date.slice(0,7);
        $(spec.date).value=draft.date;
        $(spec.date).dispatchEvent(new Event('change',{bubbles:true}));
        previewArea.innerHTML=''; save.hidden=true; draft=null;
        window.dispatchEvent(new Event(spec.event));
        renderArchive(kind);
      } catch(error) { status.textContent='저장 실패: '+error.message; }
      finally { save.disabled=false; }
    });
  }
  $('#revDailyForm').closest('.panel').hidden = true;
  $('#revDailyRows').closest('.panel').hidden = true;
  const overview = $('#page-overview');
  for (const child of overview.children) if (!child.classList.contains('head')) child.hidden = true;
  overview.querySelector('.head .sub').textContent = '월별 매출 및 1차 거래처 엑셀 보고서';
  $('#overviewMonth').hidden = true;
  $('#page-revenue .head .sub').textContent = '월별 엑셀 보고서와 직접 입력 자료를 각각 확인할 수 있습니다.';
  $('#revDate').closest('label').firstChild.textContent = '조회 기준일';
  $('#revDate').closest('.panel').querySelector('.panel-sub').textContent = '직접 입력 자료의 조회 기준일입니다. 엑셀 보고서는 아래 조회 월에서 확인하세요.';
  $('#pdDate').closest('label').firstChild.textContent = '조회 기준일';
  $('#pdDate').closest('.panel').querySelector('.panel-sub').textContent = '직접 입력 자료의 조회 기준일입니다. 엑셀 보고서는 아래 조회 월에서 확인하세요.';
  setup('revenue'); setup('dealer');
  for (const kind of Object.keys(specs)) { renderArchive(kind); renderManagementReports(kind); }
  window.addEventListener('revenue-data-changed',()=>{renderArchive('revenue');renderManagementReports('revenue')});
  window.addEventListener('dealer-data-changed',()=>{renderArchive('dealer');renderManagementReports('dealer')});
  window.addEventListener('portal-bulk-deleted',event=>{
    for (const [kind,spec] of Object.entries(specs)) if (event.detail.key===spec.key) { renderArchive(kind); renderManagementReports(kind); }
  });
})();
