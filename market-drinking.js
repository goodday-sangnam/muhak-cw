(() => {
  'use strict';
  const products = ['좋은데이','톡시리즈','화이트소주','부산갈매기','무학 기타','참이슬','진로','하이트진로 기타','대선','부산','대선 기타','새로','청하','롯데 기타'];
  const key = 'moa-performance-v1';
  const ALL_AREAS = '__all__';
  const validNumber = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
  const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value+'T00:00:00Z')) && new Date(value+'T00:00:00Z').toISOString().slice(0,10) === value;
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number = value => value == null ? '-' : Number(value).toLocaleString('ko-KR',{maximumFractionDigits:2});
  const ratio = row => row.total > 0 ? row.muhak / row.total * 100 : null;
  function roster(rows, month) {
    return [...new Set([...rows.filter(row => (row.managerType === '판촉매니저' || row.manager === '판촉매니저') &&
      (row.recordType === 'salesGoal' ? row.month === month : String(row.date || '').slice(0,7) === month))
      .map(row=>String(row.managerName || '').trim()).filter(Boolean),'진영진'])].sort((a,b)=>a.localeCompare(b,'ko'));
  }
  function monthly(rows, area, month) {
    const matching = rows.filter(row=>(area === ALL_AREAS || row.area === area) && row.date.slice(0,7) === month);
    if (!matching.length) return null;
    const result = matching.reduce((sum,row)=>({total:sum.total+row.total,muhak:sum.muhak+row.muhak}),{total:0,muhak:0});
    return {...result,rate:ratio(result),count:matching.length};
  }
  function parseWorkbook(workbook, names, xlsx) {
    const sheet = workbook.Sheets['일별 DB'];
    if (!sheet || !sheet['!ref']) throw new Error("'일별 DB' 시트를 찾지 못했습니다.");
    const cell = (col,row) => sheet[xlsx.utils.encode_cell({c:col,r:row-1})];
    const value = (col,row) => cell(col,row)?.v;
    const text = (col,row) => String(value(col,row) ?? '').trim();
    const numeric = (col,row) => {
      const item=cell(col,row);
      if (!item || item.v == null || item.v === '') return 0;
      if (item.t === 'e' || !validNumber(item.v)) throw new Error(`${xlsx.utils.encode_cell({c:col,r:row-1})} 숫자 오류`);
      return item.v;
    };
    const rows=[],warnings=[], allowed=new Set(names), end=xlsx.utils.decode_range(sheet['!ref']).e.r+1;
    let excluded=0;
    for (let i=13;i<=end;i++) {
      const year=value(0,i), month=value(1,i), day=value(2,i), manager=text(5,i);
      if (year == null && month == null && day == null) continue;
      if (!allowed.has(manager)) { excluded++; continue; }
      try {
        if (![year,month,day].every(Number.isInteger) || year < 1900 || year > 2100) throw new Error('연도·월·일 오류');
        const date=`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
        if (!validDate(date) || !text(8,i)) throw new Error('날짜 또는 상권 오류');
        const quantities=products.map((_,j)=>numeric(17+j,i));
        const total=numeric(10,i), calculated=quantities.reduce((a,b)=>a+b,0);
        if (Math.abs(total-calculated)>0.001) throw new Error('소주음용 테이블 수와 제품별 합계 불일치');
        rows.push({date,manager,branch:text(4,i),district:text(6,i),team:text(7,i),area:text(8,i),staff:numeric(9,i),visited:numeric(11,i),additional:numeric(12,i),conversion:numeric(13,i),quantities,total,muhak:quantities.slice(0,5).reduce((a,b)=>a+b,0),sourceRow:i});
      } catch(error) { warnings.push(`${i}행 (${manager}): ${error.message}`); }
    }
    return {rows,warnings,excluded};
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports={products,roster,monthly,parseWorkbook,validDate}; return; }
  const $ = selector=>document.querySelector(selector);
  const admin = sessionStorage.getItem('moa-role') === 'admin';
  const style=document.createElement('style');
  style.textContent=`
    .market-controls{display:flex;align-items:end;gap:12px;flex-wrap:wrap}.market-controls label{min-width:145px;flex:1}
    .market-note{font-size:12px;color:#68718c;line-height:1.55}.market-chart{overflow-x:auto}.market-chart svg{display:block;width:100%;min-width:620px;height:230px}
    .market-form-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}.market-form-grid label{font-size:13px;font-weight:700}
    .market-form-grid input,.market-form-grid select{width:100%;margin-top:5px}.market-table{max-height:55vh}.market-status{white-space:pre-wrap;overflow-wrap:anywhere}
  `;
  document.head.append(style);
  $('.sidebar').insertAdjacentHTML('beforeend','<a class="nav-link" data-page="market-drinking" href="#market-drinking">◈ 상권 음용비</a>');
  $('#appGrid').insertAdjacentHTML('beforeend','<button class="app-card" type="button" data-open="market-drinking" data-search="상권 음용비"><span class="app-icon">📈</span><span>상권 음용비</span></button>');
  $('#mainContent').insertAdjacentHTML('beforeend',`
    <section id="page-market-drinking" class="page">
      <div class="head"><div><h1>상권 음용비</h1><p class="sub">상권별 무학 음용비와 월별 변화를 확인합니다.</p></div></div>
      <section class="panel"><div class="market-controls"><div><h2>월별 무학 음용비 추이</h2></div><label>상권<select id="marketArea"></select></label><label>기준 연도<input id="marketYear" type="number" min="1900" max="2100"></label></div>
        <p class="market-note">무학 음용비 = 무학 제품 테이블 수 합계 ÷ 전체 소주 음용 테이블 수 합계. ‘창원지점 전체 평균’은 저장된 모든 상권의 테이블 수를 합산해 계산합니다. 자료가 없는 달이나 전체가 0인 달은 표시하지 않습니다.</p>
        <div class="market-chart" id="marketChart"></div>
        <div class="market-controls"><label>비교 기준 월<input id="marketFrom" type="month"></label><label>비교 대상 월<input id="marketTo" type="month"></label></div>
        <p id="marketComparison" class="market-note"></p><div class="tablewrap"><table><thead><tr><th>월</th><th>무학 테이블</th><th>전체 테이블</th><th>음용비</th></tr></thead><tbody id="marketMonthly"></tbody></table></div>
      </section>
      <section class="panel" id="marketImportPanel"><h2>엑셀 자동 기입</h2><p class="market-note">실적관리에서 선택한 월의 판촉매니저 목표·실적 명단과 진영진만 포함합니다. ‘일별 DB’의 날짜와 상권별 자료를 사용합니다. 같은 월을 다시 저장하면 그 월의 엑셀 자료만 교체하며 직접 입력한 자료는 유지합니다.</p>
        <p id="marketRoster" class="market-note"></p><input type="file" id="marketFile" accept=".xlsx,.xls"><button type="button" class="btn" id="marketPreview">미리보기</button><button type="button" class="btn primary" id="marketImport" disabled>엑셀 저장</button><p id="marketPreviewStatus" class="market-note market-status"></p>
      </section>
      <section class="panel" id="marketManualPanel"><h2>일일 자료 직접 입력</h2><p class="market-note">제품별 테이블 수를 입력하면 전체와 무학 음용비가 자동 계산됩니다. 빈 숫자 칸은 0으로 계산합니다.</p>
        <form id="marketForm"><input type="hidden" id="marketId"><div class="market-form-grid">
          <label>일자<input type="date" id="marketDate" required></label><label>담당자<select id="marketManager" required></select></label><label>지점<input id="marketBranch" value="창원"></label><label>지역<input id="marketDistrict"></label><label>ML/MD<input id="marketTeam"></label><label>상권<input id="marketInputArea" required></label>
          <label>판촉인원<input id="marketStaff" type="number" min="0" step="1"></label><label>방문업체 수<input id="marketVisited" type="number" min="0" step="1"></label><label>추가테이블<input id="marketAdditional" type="number" min="0" step="1"></label><label>전환판촉<input id="marketConversion" type="number" min="0" step="1"></label>
          ${products.map((name,i)=>`<label>${esc(name)}<input type="number" min="0" step="1" data-market-product="${i}"></label>`).join('')}
        </div><div class="actions"><button type="button" class="btn" id="marketReset">초기화</button><button type="submit" class="btn primary">저장</button></div></form>
      </section>
      <section class="panel"><div class="market-controls"><h2>일일 자료</h2><label>조회 월<input id="marketListMonth" type="month"></label><button class="btn" type="button" id="marketExport">엑셀 내려받기</button></div><p class="market-note">직접 입력과 엑셀 자료는 함께 합산됩니다. 같은 자료를 중복 입력하지 않도록 확인해 주세요. 표는 가로로 스크롤할 수 있습니다.</p><div class="tablewrap market-table"><table><thead><tr><th>일자</th><th>담당자</th><th>지점</th><th>지역</th><th>ML/MD</th><th>상권</th><th>판촉인원</th><th>방문업체</th><th>추가</th><th>전환</th>${products.map(name=>`<th>${esc(name)}</th>`).join('')}<th>무학</th><th>전체</th><th>음용비</th><th>출처</th><th>작업</th></tr></thead><tbody id="marketRows"></tbody></table></div><p id="marketStatus" class="market-note market-status" role="status"></p></section>
    </section>`);
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  $('#marketYear').value=today.slice(0,4); $('#marketFrom').value=today.slice(0,4)+'-01'; $('#marketTo').value=today.slice(0,7); $('#marketListMonth').value=today.slice(0,7); $('#marketDate').value=today;
  $('#marketImportPanel').hidden=!admin; $('#marketManualPanel').hidden=!admin;
  let documents=[], draft=null, busy=false, previewVersion=0;
  const status=$('#marketStatus');
  function getRoster() {
    const rows=JSON.parse(localStorage.getItem(key)||'[]');
    if(!Array.isArray(rows)) throw new Error('판촉매니저 자료 형식이 올바르지 않습니다.');
    const month=$('#performanceMonth').value;
    if(!/^\d{4}-\d{2}$/.test(month)) throw new Error('실적관리에서 명단 기준 월을 먼저 선택해 주세요.');
    return {month,names:roster(rows,month)};
  }
  function updateRoster() {
    const {month,names}=getRoster(), select=$('#marketManager'), previous=select.value;
    select.innerHTML=names.map(name=>`<option value="${esc(name)}">${esc(name)}</option>`).join('');
    if(names.includes(previous))select.value=previous;
    $('#marketRoster').textContent=`명단 기준: ${month} · ${names.join(', ')}${names.length===1?' · 선택한 월에 등록된 판촉매니저가 없어 진영진만 포함됩니다. 실적관리의 조회 월을 확인해 주세요.':''}`;
    return {month,names};
  }
  function flatten() {
    const result=[];
    for(const doc of documents) {
      if(doc.kind==='workbook' && Array.isArray(doc.rows)) result.push(...doc.rows.map(row=>({...row,source:'엑셀'})));
      else if(doc.kind==='manual' && doc.row) result.push({...doc.row,source:'직접 입력',id:doc.id});
    }
    return result;
  }
  async function load() {
    if(window.parent===window || typeof window.parent.portalMarketList!=='function') throw new Error('공유 포털에 다시 로그인해 주세요.');
    const rows=await window.parent.portalMarketList();
    if(!Array.isArray(rows))throw new Error('상권 음용비 자료 형식이 올바르지 않습니다.');
    documents=rows;render();
  }
  function chart(values,year,area) {
    const width=660, left=36, bottom=180, height=145, max=100, step=(width-left-20)/11;
    const points=values.map((entry,i)=>entry?.rate == null ? null : `${(left+i*step).toFixed(1)},${(bottom-entry.rate/max*height).toFixed(1)}`);
    const lines=points.slice(1).map((p,i)=>p&&points[i]?`<line x1="${points[i].split(',')[0]}" y1="${points[i].split(',')[1]}" x2="${p.split(',')[0]}" y2="${p.split(',')[1]}" stroke="#27815e" stroke-width="2"/>`:'').join('');
    const circles=points.map((p,i)=>p?`<circle cx="${p.split(',')[0]}" cy="${p.split(',')[1]}" r="4" fill="#27815e"><title>${year}-${String(i+1).padStart(2,'0')}: ${number(values[i].rate)}%</title></circle>`:'').join('');
    const labels=values.map((_,i)=>`<text x="${left+i*step}" y="202" text-anchor="middle" font-size="11">${i+1}월</text>`).join('');
    return `<svg viewBox="0 0 ${width} 230" role="img" aria-label="${esc(area)} ${esc(year)}년 무학 음용비"><line x1="${left}" x2="${width-20}" y1="${bottom}" y2="${bottom}" stroke="#cdd5d1"/><text x="0" y="40" font-size="10">100%</text><text x="10" y="${bottom}" font-size="10">0%</text>${lines}${circles}${labels}</svg>`;
  }
  function render() {
    const rows=flatten(), select=$('#marketArea'), selected=select.value;
    const areas=[...new Set(rows.map(row=>row.area).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'));
    select.innerHTML=`<option value="${ALL_AREAS}">창원지점 전체 평균</option>`+areas.map(area=>`<option value="${esc(area)}">${esc(area)}</option>`).join('');
    select.value=areas.includes(selected)?selected:ALL_AREAS;
    const area=select.value, year=$('#marketYear').value;
    const values=Array.from({length:12},(_,i)=>monthly(rows,area,`${year}-${String(i+1).padStart(2,'0')}`));
    const areaLabel=area===ALL_AREAS?'창원지점 전체 평균':area;
    $('#marketChart').innerHTML=rows.length?chart(values,year,areaLabel):'<p class="empty">등록된 자료가 없습니다.</p>';
    $('#marketMonthly').innerHTML=values.map((value,i)=>`<tr><td>${esc(year)}-${String(i+1).padStart(2,'0')}</td><td>${number(value?.muhak)}</td><td>${number(value?.total)}</td><td>${value?.rate == null?'-':number(value.rate)+'%'}</td></tr>`).join('');
    const from=$('#marketFrom').value,to=$('#marketTo').value, a=monthly(rows,area,from),b=monthly(rows,area,to);
    const delta=a?.rate != null&&b?.rate != null?b.rate-a.rate:null, change=delta != null&&a.rate!==0?delta/a.rate*100:null;
    $('#marketComparison').textContent=`${from || '-'} → ${to || '-'}: ${a?.rate == null?'-':number(a.rate)+'%'} → ${b?.rate == null?'-':number(b.rate)+'%'} · 증감 ${delta==null?'-':number(delta)+'%p'} · 증감률 ${change==null?'-':number(change)+'%'} (기준값 0 또는 자료 없음은 증감률 미표시)`;
    const list=rows.filter(row=>row.date.startsWith($('#marketListMonth').value)).sort((a,b)=>b.date.localeCompare(a.date)||a.area.localeCompare(b.area,'ko'));
    $('#marketRows').innerHTML=list.length?list.map(row=>`<tr><td>${esc(row.date)}</td><td>${esc(row.manager)}</td><td>${esc(row.branch)}</td><td>${esc(row.district)}</td><td>${esc(row.team)}</td><td>${esc(row.area)}</td><td>${number(row.staff)}</td><td>${number(row.visited)}</td><td>${number(row.additional)}</td><td>${number(row.conversion)}</td>${products.map((_,i)=>`<td>${number(row.quantities[i])}</td>`).join('')}<td>${number(row.muhak)}</td><td>${number(row.total)}</td><td>${ratio(row)==null?'-':number(ratio(row))+'%'}</td><td>${esc(row.source)}</td><td>${admin&&row.id?`<button class="btn" type="button" data-market-edit="${esc(row.id)}">수정</button> <button class="btn delete" type="button" data-market-delete="${esc(row.id)}">삭제</button>`:'-'}</td></tr>`).join(''):`<tr><td colspan="${products.length+15}" class="empty">해당 월의 자료가 없습니다.</td></tr>`;
  }
  function open() {
    document.querySelectorAll('.page').forEach(page=>page.classList.toggle('active',page.id==='page-market-drinking'));
    document.querySelectorAll('.nav-link').forEach(link=>link.classList.toggle('active',link.dataset.page==='market-drinking'));
    $('#crumbTitle').textContent='상권 음용비';
    if(matchMedia('(max-width:720px)').matches){document.body.classList.add('mobile-mode');$('#mobileHome').hidden=true;$('#mainContent').hidden=false}
    else if(location.protocol!=='about:')history.replaceState(null,'','#market-drinking');
    window.scrollTo(0,0);
    try {updateRoster();load().catch(error=>{status.textContent='자료 조회 실패: '+error.message+' · Supabase 상권 음용비 SQL 적용 여부를 확인해 주세요.'})}
    catch(error){status.textContent=error.message}
  }
  $('.nav-link[data-page="market-drinking"]').addEventListener('click',event=>{event.preventDefault();open()});
  $('[data-open="market-drinking"]').addEventListener('click',event=>{event.stopPropagation();open()});
  window.addEventListener('portal-mobile-restore',event=>{if(event.detail?.page==='market-drinking')load().catch(error=>{status.textContent='자료 조회 실패: '+error.message})});
  for(const id of ['marketArea','marketYear','marketFrom','marketTo','marketListMonth'])$('#'+id).addEventListener('change',render);
  $('#marketFile').addEventListener('change',()=>{previewVersion++;draft=null;$('#marketImport').disabled=true;$('#marketPreviewStatus').textContent=''});
  $('#marketPreview').addEventListener('click',async()=>{
    const version=++previewVersion;draft=null;$('#marketImport').disabled=true;
    try {
      const file=$('#marketFile').files[0];if(!file)throw new Error('엑셀 파일을 선택해 주세요.');
      const selected=getRoster(), workbook=XLSX.read(await file.arrayBuffer(),{type:'array'}), result=parseWorkbook(workbook,selected.names,XLSX);
      if(version!==previewVersion)return;
      const current=getRoster();
      if(current.month!==selected.month||JSON.stringify(current.names)!==JSON.stringify(selected.names))throw new Error('판촉 명단이 변경되었습니다. 다시 미리보기 해 주세요.');
      const months=[...new Set(result.rows.map(row=>row.date.slice(0,7)))].sort();
      $('#marketPreviewStatus').textContent=`기준 명단 ${selected.month} · 포함 ${result.rows.length}행 · 제외 ${result.excluded}행 · 저장 월 ${months.join(', ') || '없음'}\n${result.warnings.length?'확인이 필요한 행 (저장 제외):\n'+result.warnings.join('\n'):'오류 행 없음'}`;
      if(!result.rows.length){$('#marketPreviewStatus').textContent+='\n명단에 해당하는 유효한 자료가 없습니다.';return}
      draft={...result,months,month:selected.month,names:selected.names};$('#marketImport').disabled=false;
    }catch(error){if(version===previewVersion)$('#marketPreviewStatus').textContent=(error.message||'파일을 읽지 못했습니다.')}
  });
  $('#marketImport').addEventListener('click',async()=>{
    if(!draft||busy)return;
    let saved=false;
    try {
      const current=getRoster();
      if(current.month!==draft.month||JSON.stringify(current.names)!==JSON.stringify(draft.names))throw new Error('판촉 명단이 변경되었습니다. 다시 미리보기 해 주세요.');
      if(!confirm(`${draft.month} 명단 기준 ${draft.rows.length}행을 저장합니다. ${draft.warnings.length?`오류 ${draft.warnings.length}행은 저장되지 않습니다. `:''}${draft.months.join(', ')}의 기존 엑셀 자료는 교체되고 직접 입력은 유지됩니다. 계속할까요?`))return;
      busy=true;$('#marketImport').disabled=true;
      const reports=draft.months.map(month=>({id:'market-workbook:'+month,kind:'workbook',month,rosterMonth:draft.month,rows:draft.rows.filter(row=>row.date.startsWith(month))}));
      await window.parent.portalMarketSave(reports);saved=true;draft=null;await load();$('#marketPreviewStatus').textContent='엑셀 자료를 저장했습니다.';
    }catch(error){$('#marketPreviewStatus').textContent=(saved?'저장 완료, 재조회 실패: ':'저장 실패: ')+error.message+' · 자료를 확인해 주세요.';if(draft)$('#marketImport').disabled=false}
    finally{busy=false}
  });
  function reset() {$('#marketForm').reset();$('#marketId').value='';$('#marketDate').value=today;updateRoster()}
  $('#marketReset').addEventListener('click',reset);
  $('#marketForm').addEventListener('submit',async event=>{
    event.preventDefault();if(!admin||busy)return;
    let saved=false;
    try {
      const manager=$('#marketManager').value, date=$('#marketDate').value, area=$('#marketInputArea').value.trim(), names=getRoster().names;
      if(!validDate(date)||!area||!names.includes(manager))throw new Error('날짜, 담당자, 상권을 확인해 주세요.');
      const read=id=>{const value=$('#'+id).value;const n=value===''?0:Number(value);if(!validNumber(n))throw new Error('숫자 항목을 확인해 주세요.');return n};
      const quantities=[...document.querySelectorAll('[data-market-product]')].map(input=>{const n=input.value===''?0:Number(input.value);if(!validNumber(n))throw new Error('제품별 테이블 수를 확인해 주세요.');return n});
      const row={date,manager,area,branch:$('#marketBranch').value.trim(),district:$('#marketDistrict').value.trim(),team:$('#marketTeam').value.trim(),staff:read('marketStaff'),visited:read('marketVisited'),additional:read('marketAdditional'),conversion:read('marketConversion'),quantities,total:quantities.reduce((a,b)=>a+b,0),muhak:quantities.slice(0,5).reduce((a,b)=>a+b,0)};
      const id=$('#marketId').value||'market-manual:'+crypto.randomUUID();
      busy=true;await window.parent.portalMarketSave([{id,kind:'manual',row}]);saved=true;reset();await load();status.textContent='자료를 저장했습니다.';
    }catch(error){status.textContent=(saved?'저장 완료, 재조회 실패: ':'저장 실패: ')+error.message}
    finally{busy=false}
  });
  $('#marketRows').addEventListener('click',async event=>{
    const edit=event.target.closest('[data-market-edit]'),remove=event.target.closest('[data-market-delete]');
    if(edit){
      const doc=documents.find(item=>item.id===edit.dataset.marketEdit),row=doc?.row;if(!row)return;
      try{updateRoster();if(!getRoster().names.includes(row.manager))throw new Error('이 담당자는 현재 선택한 월의 판촉 명단에 없습니다. 실적관리에서 해당 월을 선택해 주세요.');
        $('#marketId').value=doc.id;$('#marketDate').value=row.date;$('#marketManager').value=row.manager;$('#marketInputArea').value=row.area;
        for(const [id,field] of [['marketBranch','branch'],['marketDistrict','district'],['marketTeam','team'],['marketStaff','staff'],['marketVisited','visited'],['marketAdditional','additional'],['marketConversion','conversion']])$('#'+id).value=row[field]??'';
        document.querySelectorAll('[data-market-product]').forEach((input,i)=>{input.value=row.quantities[i]});$('#marketForm').scrollIntoView({behavior:'smooth'});
      }catch(error){status.textContent=error.message}
    } else if(remove&&!busy&&confirm('직접 입력 자료를 삭제할까요?')){
      let deleted=false;
      try{busy=true;await window.parent.portalMarketDelete(remove.dataset.marketDelete);deleted=true;await load();status.textContent='자료를 삭제했습니다.'}catch(error){status.textContent=(deleted?'삭제 완료, 재조회 실패: ':'삭제 실패: ')+error.message}finally{busy=false}
    }
  });
  $('#marketExport').addEventListener('click',()=>{
    try{
      const rows=flatten().filter(row=>row.date.startsWith($('#marketListMonth').value));
      if(!rows.length)throw new Error('내려받을 자료가 없습니다.');
      const data=[['일자','담당자','지점','지역','ML/MD','상권','판촉인원','방문업체 수','추가테이블','전환판촉',...products,'전체 테이블','무학 테이블','무학 음용비(%)','출처'],
        ...rows.map(row=>[row.date,row.manager,row.branch,row.district,row.team,row.area,row.staff,row.visited,row.additional,row.conversion,...row.quantities,row.total,row.muhak,ratio(row),row.source])];
      const workbook=XLSX.utils.book_new();XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet(data),'상권 음용비');XLSX.writeFile(workbook,`상권음용비_${$('#marketListMonth').value}.xlsx`);
    }catch(error){status.textContent='엑셀 내려받기 실패: '+error.message}
  });
})();
