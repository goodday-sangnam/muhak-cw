(() => {
  'use strict';
  const RECORDS = 'moa-performance-v1';
  const SALES = 'moa-product-sales-v1';
  const $ = selector => document.querySelector(selector);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const format = value => Number(value || 0).toLocaleString('ko-KR');
  const isAdmin = () => sessionStorage.getItem('moa-role') === 'admin';
  function parseWorkbook(workbook) {
    const sheet = workbook.Sheets.Sheet1 || workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) throw new Error('회수입고 집계표 시트를 찾지 못했습니다.');
    const rows = XLSX.utils.sheet_to_json(sheet,{header:1,defval:null,raw:true});
    const headerIndex = rows.findIndex(row => ['담당자','품명','품목소분류','용기반환용도','수량'].every(label=>row.includes(label)));
    if (headerIndex < 0) throw new Error('담당자, 품명, 품목소분류, 용기반환용도, 수량 열을 찾지 못했습니다.');
    const headers = rows[headerIndex], index = label => headers.indexOf(label);
    const result = new Map();
    let detailCount = 0;
    for (const [offset,row] of rows.slice(headerIndex+1).entries()) {
      const line = headerIndex + offset + 2;
      const manager = String(row[index('담당자')] ?? '').trim();
      const product = String(row[index('품명')] ?? '').trim();
      if (!manager || !product) continue;
      if (!result.has(manager)) result.set(manager,{managerName:manager,greenBottle:0,clearBottle:0,recoveredQuantity:0});
      if (product.toUpperCase()==='TOTAL'||/소계$/.test(product)) continue;
      if (String(row[index('품목소분류')] ?? '').trim()!=='유리병') continue;
      const green = product.includes('360ml 녹색 유리병');
      const clear = product.includes('360ml 투명 유리병');
      if (!green&&!clear) continue;
      const quantity = row[index('수량')];
      if (typeof quantity!=='number'||!Number.isFinite(quantity)||quantity<0) throw new Error(`${line}행 ${product} 수량을 확인해 주세요.`);
      const managerRow=result.get(manager);
      if (green) managerRow.greenBottle+=quantity;
      if (clear) managerRow.clearBottle+=quantity;
      managerRow.recoveredQuantity+=quantity;
      detailCount++;
    }
    if (!detailCount) throw new Error('360ml 유리병 상세 회수 내역을 찾지 못했습니다.');
    return [...result.values()].sort((a,b)=>a.managerName.localeCompare(b.managerName,'ko'));
  }
  function readRows(key) {
    const value=JSON.parse(localStorage.getItem(key)||'[]');
    if (!Array.isArray(value)) throw new Error('저장된 자료 형식이 올바르지 않습니다.');
    return value;
  }
  function salesByManager(month) {
    const rows=readRows(SALES);
    const reports=rows.filter(row=>row.recordType==='revenueWorkbook'&&row.date?.slice(0,7)===month).sort((a,b)=>b.date.localeCompare(a.date));
    if (reports.length) return {source:`매출관리 월별 엑셀 보고서 (${reports[0].date} 기준)`,values:new Map((reports[0].managers||[]).map(row=>[String(row.name||'').trim(),row.qtyTotal==null?null:Number(row.qtyTotal)]))};
    const daily=rows.filter(row=>row.recordType==='revenueDaily'&&row.date?.slice(0,7)===month);
    if (daily.length) {
      const values=new Map();
      for (const row of daily) {
        const name=String(row.manager||'').trim();
        if (name) values.set(name,(values.get(name)||0)+Number(row.qty||0));
      }
      return {source:'매출관리 직접 입력 일일 실적 합계',values};
    }
    return {source:'해당 월의 매출관리 자료 없음',values:new Map()};
  }
  function summarizeReturns(rows, sales) {
    if (!rows.length) return {rate:null,note:'해당 월의 회수입고 자료가 없습니다.'};
    const names=new Set(rows.map(row=>row.managerName));
    if (rows.some(row=>!Number.isFinite(sales.get(row.managerName))||sales.get(row.managerName)<0)||
        [...sales.keys()].some(name=>!names.has(name))) {
      return {rate:null,note:'담당자별 회수·판매 자료를 모두 확인해 주세요.'};
    }
    if (rows.some(row=>!Number.isFinite(row.recoveredQuantity)||row.recoveredQuantity<0)) {
      return {rate:null,note:'회수 수량을 확인해 주세요.'};
    }
    const recovered=rows.reduce((sum,row)=>sum+row.recoveredQuantity,0);
    const sold=rows.reduce((sum,row)=>sum+sales.get(row.managerName),0);
    if (!sold) return {rate:null,note:'판매량 합계가 0입니다.'};
    return {rate:recovered/sold*100,note:`회수 ${format(recovered)}본 / 판매 ${format(sold)}본`};
  }
  function render() {
    const month=$('#performanceMonth').value;
    const all=readRows(RECORDS), imported=all.filter(row=>row.recordType==='salesReturnSummary'&&row.reportMonth===month);
    const sales=salesByManager(month);
    const summary=summarizeReturns(imported,sales.values);
    $('#performanceSalesRate').textContent=summary.rate==null?'-':`${summary.rate.toFixed(1)}%`;
    $('#performanceSalesNote').textContent=summary.note;
    $('#salesReturnAdmin').hidden=!isAdmin();
    $('#salesReturnPanel thead .admin-column').hidden=!isAdmin();
    $('#salesReturnSource').textContent=sales.source;
    $('#salesReturnRows').innerHTML=imported.length?imported.sort((a,b)=>a.managerName.localeCompare(b.managerName,'ko')).map(row=>{
      const sold=sales.values.get(row.managerName),ratio=Number.isFinite(sold)&&sold>0?row.recoveredQuantity/sold*100:null;
      const rate=ratio==null?'-':`${ratio.toFixed(1)}%`;
      return `<tr><td>${escape(row.managerName)}</td><td class="num">${format(row.greenBottle)}</td><td class="num">${format(row.clearBottle)}</td><td class="num">${format(row.recoveredQuantity)}</td><td class="num">${sold==null||!Number.isFinite(sold)?'매출 자료 없음':format(sold)}</td><td class="num">${rate}</td><td class="num">${ratio==null?'-':`${(ratio/100*100).toFixed(1)}%`}</td><td class="admin-column" ${isAdmin()?'':'hidden'}><button type="button" class="btn delete" data-sales-return-delete="${escape(row.id)}">삭제</button></td></tr>`;
    }).join(''):'<tr><td class="empty" colspan="8">선택한 월의 회수입고 자료가 없습니다.</td></tr>';
    $('#salesReturnRows').querySelectorAll('.admin-column').forEach(cell=>cell.hidden=!isAdmin());
  }
  const page=$('#salesManagerPage');
  page.querySelector('.performance-page-head').insertAdjacentHTML('afterend',`
    <section class="panel tablepanel" id="salesReturnPanel">
      <div class="tablehead"><div><h2>360ml 유리병 회수 집계율 및 달성률</h2><div class="panel-sub">집계율 = 회수 수량 ÷ 같은 달 매출관리의 담당자별 실제 판매 수량 · 달성률 목표 100%. 파렛트와 P-BOX는 제외합니다.</div></div></div>
      <div class="panel-sub" style="padding:0 18px">회수입고 파일의 기준 월은 파일에 없어 조회 월을 사용합니다. 매출은 해당 월의 가장 최근 매출관리 보고서 수량을 기준으로 합니다. TOTAL과 소계 행은 중복 합산하지 않습니다.</div>
      <div id="salesReturnAdmin" class="panel" style="margin:12px 18px">
        <label>회수입고 집계표 (.xlsx)<input id="salesReturnFile" type="file" accept=".xlsx"></label>
        <div class="panel-sub">조회 월을 선택한 후 파일을 선택하면 자동으로 내용을 읽습니다. 미리보기를 확인한 뒤 저장해 주세요.</div>
        <div class="actions"><button id="salesReturnSave" class="btn primary" type="button" hidden>확인 후 저장</button></div>
        <div id="salesReturnStatus" class="status" role="status"></div><div id="salesReturnPreview"></div>
      </div>
      <div class="panel-sub" id="salesReturnSource" style="padding:0 18px"></div>
      <div class="tablewrap"><table><thead><tr><th>담당자</th><th class="num">녹색 유리병 회수</th><th class="num">투명 유리병 회수</th><th class="num">회수 합계</th><th class="num">실제 판매 수량</th><th class="num">집계율</th><th class="num">달성률</th><th class="admin-column">작업</th></tr></thead><tbody id="salesReturnRows"></tbody></table></div>
    </section>`);
  const file=$('#salesReturnFile'),save=$('#salesReturnSave'),preview=$('#salesReturnPreview'),status=$('#salesReturnStatus');
  let draft=null,readVersion=0;
  function clearDraft(){readVersion++;draft=null;preview.innerHTML='';save.hidden=true;status.textContent=''}
  $('#performanceMonth').addEventListener('change',()=>{clearDraft();file.value='';render()});
  file.addEventListener('change',async()=>{
    clearDraft();
    const version=readVersion,selectedFile=file.files[0],month=$('#performanceMonth').value;
    if (!selectedFile) return;
    try {
      if (!isAdmin()) throw new Error('관리자만 파일을 등록할 수 있습니다.');
      if (!/\.xlsx$/i.test(selectedFile.name)) throw new Error('.xlsx 엑셀 파일을 선택해 주세요.');
      if (selectedFile.size>25*1024*1024) throw new Error('파일 크기는 25MB 이하여야 합니다.');
      if (!month) throw new Error('조회 월을 먼저 선택해 주세요.');
      if (!window.XLSX) throw new Error('엑셀 처리 프로그램을 불러오지 못했습니다. 새로고침해 주세요.');
      status.textContent='엑셀을 읽고 있습니다…';
      const bytes=await selectedFile.arrayBuffer();
      if (version!==readVersion) return;
      const workbook=XLSX.read(bytes,{type:'array',sheetRows:10000});
      const managers=parseWorkbook(workbook);
      draft={month,managers};
      const sales=salesByManager(month);
      preview.innerHTML=`<p class="panel-sub">${escape(month)} 자료로 저장합니다. 매출 기준: ${escape(sales.source)}. 기존 월별 회수자료가 있으면 교체됩니다.</p><div class="tablewrap"><table><thead><tr><th>담당자</th><th class="num">녹색 유리병</th><th class="num">투명 유리병</th><th class="num">회수 합계</th><th class="num">판매 수량</th><th class="num">집계율 / 달성률</th></tr></thead><tbody>${managers.map(row=>{const sold=sales.values.get(row.managerName),ratio=Number.isFinite(sold)&&sold>0?`${(row.recoveredQuantity/sold*100).toFixed(1)}%`:'-';return`<tr><td>${escape(row.managerName)}</td><td class="num">${format(row.greenBottle)}</td><td class="num">${format(row.clearBottle)}</td><td class="num">${format(row.recoveredQuantity)}</td><td class="num">${sold==null||!Number.isFinite(sold)?'매출 자료 없음':format(sold)}</td><td class="num">${ratio}</td></tr>`}).join('')}</tbody></table></div>`;
      save.hidden=false;
      status.textContent=`${managers.length}명 담당자의 360ml 유리병 회수 수량을 읽었습니다.`;
    } catch(error) { if(version===readVersion) status.textContent='읽기 실패: '+error.message; }
  });
  save.addEventListener('click',async()=>{
    if (!draft||!isAdmin()) return;
    try {
      if (draft.month!==$('#performanceMonth').value) throw new Error('조회 월이 바뀌었습니다. 엑셀을 다시 읽어 주세요.');
      if (window.parent===window||typeof window.parent.persistPortalCollection!=='function'||window.parent.portalPerformanceDiffVersion!==1) throw new Error('공유 포털을 새로고침한 뒤 다시 시도해 주세요.');
      const existing=readRows(RECORDS),previous=existing.filter(row=>row.recordType==='salesReturnSummary'&&row.reportMonth===draft.month);
      if (previous.length&&!confirm(`${draft.month}에 등록된 회수입고 자료 ${previous.length}건을 새 파일로 교체할까요?`)) return;
      const next=[...existing.filter(row=>!(row.recordType==='salesReturnSummary'&&row.reportMonth===draft.month)),...draft.managers.map(row=>({...row,id:`sales-return:${draft.month}:${encodeURIComponent(row.managerName)}`,recordType:'salesReturnSummary',reportMonth:draft.month}))];
      save.disabled=true;file.disabled=true;$('#performanceMonth').disabled=true;status.textContent='클라우드에 저장 중…';
      await window.parent.persistPortalCollection(RECORDS,JSON.stringify(next),JSON.stringify(existing));
      window.parent.localStorage.setItem(RECORDS,JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('sales-return-data-changed'));
      status.textContent=`${draft.month} 회수입고 자료 ${draft.managers.length}건을 저장했습니다.`;
      preview.innerHTML='';save.hidden=true;draft=null;file.value='';render();
    } catch(error) { status.textContent='저장 실패: '+error.message; }
    finally { save.disabled=false;file.disabled=false;$('#performanceMonth').disabled=false; }
  });
  $('#salesReturnRows').addEventListener('click',async event=>{
    const button=event.target.closest('[data-sales-return-delete]');
    if (!button||!isAdmin()||!confirm('이 담당자의 회수입고 자료를 삭제할까요?')) return;
    try {
      const existing=readRows(RECORDS),next=existing.filter(row=>row.id!==button.dataset.salesReturnDelete);
      await window.parent.persistPortalCollection(RECORDS,JSON.stringify(next),JSON.stringify(existing));
      window.parent.localStorage.setItem(RECORDS,JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('sales-return-data-changed'));
      render();
    } catch(error) { status.textContent='삭제 실패: '+error.message; }
  });
  window.addEventListener('sales-return-data-changed',render);
  window.addEventListener('revenue-data-changed',render);
  window.addEventListener('portal-bulk-deleted',event=>{if(event.detail.key===RECORDS||event.detail.key===SALES)render()});
  $('#loginForm').addEventListener('submit',()=>setTimeout(render,0));
  render();
})();
