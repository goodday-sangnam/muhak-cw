(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const products = ['대용량','담금주','블루문','톡소다','매실마을','가을국화'];
  const details = {
    담금주:['담금주 5L','담금주 3.6L','담금주 1.8L'],
    블루문:['블루문 330ml','블루문 500ml'],
    톡소다:['톡소다 캔','톡소다 병']
  };
  const sources = [
    {sheet:'담금DB',start:4,variants:[['5L','H','담금주','담금주 5L',2],['3.6L','I','담금주','담금주 3.6L',4],['1.8L','J','담금주','담금주 1.8L',8],['1.8L(25도)','K','담금주','담금주 1.8L',8]]},
    {sheet:'대용량',start:5,variants:[['좋은데이','H','대용량','',null],['화이트','I','대용량','',null]]},
    {sheet:'블루문',start:6,variants:[['330ml','H','블루문','블루문 330ml',null],['500ml','I','블루문','블루문 500ml',null]]},
    {sheet:'톡소다캔',start:4,variants:[['자몽','H','톡소다','톡소다 캔',null],['애플','I','톡소다','톡소다 캔',null],['히비스커스','J','톡소다','톡소다 캔',null],['자두','K','톡소다','톡소다 캔',null],['레몬','L','톡소다','톡소다 캔',null]]},
    {sheet:'매실마을',start:7,variants:[['매실마을','H','매실마을','',20]]},
    {sheet:'가을국화',start:7,variants:[['가을국화','H','가을국화','',12]]},
    {sheet:'자두',start:7,variants:[['자두','H','톡소다','톡소다 병',12]]},
    {sheet:'모히또',start:7,variants:[['모히또','H','톡소다','톡소다 병',12]]},
    {sheet:'딸기톡',start:7,variants:[['딸기톡','H','톡소다','톡소다 병',12]]}
  ];
  const column = (sheet, col, row) => sheet[`${col}${row}`];
  const cellText = (sheet, col, row) => String(column(sheet,col,row)?.v ?? '').trim();
  function numeric(sheet, col, row) {
    const cell = column(sheet,col,row);
    if (!cell || cell.v == null || cell.v === '') return 0;
    if (cell.t === 'e' || typeof cell.v !== 'number' || !Number.isFinite(cell.v)) throw new Error(`${col}${row} 셀의 수량을 확인해 주세요.`);
    return cell.v;
  }
  function monthNumber(value) {
    const match = String(value ?? '').match(/\d{1,2}/);
    return match ? Number(match[0]) : 0;
  }
  function parseWorkbook(workbook, month) {
    const missing = sources.filter(source=>!workbook.Sheets[source.sheet]).map(source=>source.sheet);
    if (missing.length) throw new Error(`필수 일자별 시트를 찾지 못했습니다: ${missing.join(', ')}`);
    const [year, selectedMonth] = month.split('-').map(Number), rows = [];
    for (const source of sources) {
      const sheet = workbook.Sheets[source.sheet];
      if (!sheet) continue;
      const range = XLSX.utils.decode_range(sheet['!ref'] || 'A1');
      const end = Math.min(range.e.r + 1, 10000);
      for (let row = source.start; row <= end; row++) {
        if (monthNumber(cellText(sheet,'B',row)) !== selectedMonth) continue;
        const day = monthNumber(cellText(sheet,'C',row));
        const managerName = cellText(sheet,'D',row);
        if (!day || day > 31 || !managerName) continue;
        const date = `${year}-${String(selectedMonth).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
        for (const [variant, col, product, detail, piecesPerBox] of source.variants) {
          const quantity = numeric(sheet,col,row);
          if (quantity <= 0) continue;
          rows.push({
            sourceSheet:source.sheet, sourceRow:row, sourceVariant:variant,
            sourceKey:`${source.sheet}:${variant}`, managerName, date,
            product, detail, quantity, quantityBottle:piecesPerBox == null ? null : quantity * piecesPerBox
          });
        }
      }
    }
    return rows;
  }
  function parseGoals(workbook, month) {
    const expectedMonth=Number(month.slice(5,7));
    const specs=[
      {sheet:'담금주',header:'R3',unitCell:'U3',nameCol:'R',valueCol:'S',start:5,product:'담금주',detail:'',unit:'본',allDetails:true},
      {sheet:'대용량',header:'Q21',unitCell:'T21',nameCol:'Q',valueCol:'R',start:23,product:'대용량',detail:'',unit:'박스'},
      {sheet:'블루문',header:'Q22',unitCell:'T22',nameCol:'Q',valueCol:'R',start:24,product:'블루문',detail:'',unit:'박스',allDetails:true},
      {sheet:'톡소다캔',header:'S26',unitCell:'V26',nameCol:'S',valueCol:'T',start:28,product:'톡소다',detail:'톡소다 캔',unit:'박스'},
      ...['매실마을','가을국화','자두','모히또','딸기톡'].map(sheet=>({sheet,unitCell:'N3',nameCol:'K',valueCol:'L',start:8,product:['자두','모히또','딸기톡'].includes(sheet)?'톡소다':sheet,detail:['자두','모히또','딸기톡'].includes(sheet)?'톡소다 병':'',unit:'박스'}))
    ];
    const collected=new Map();
    for (const spec of specs) {
      const sheet=workbook.Sheets[spec.sheet];
      if (!sheet) throw new Error(`목표 시트 '${spec.sheet}'을 찾지 못했습니다.`);
      if (spec.header) {
        const label=String(sheet[spec.header]?.v??'');
        const match=label.match(/(\d{1,2})\s*월\s*목표/);
        if (!match||Number(match[1])!==expectedMonth) throw new Error(`'${spec.sheet}'의 월 목표 표기가 조회 월과 다릅니다. ${spec.header} 셀을 확인해 주세요.`);
      }
      if (!String(sheet[spec.unitCell]?.v??'').includes(spec.unit)) throw new Error(`'${spec.sheet}'의 목표 단위를 확인해 주세요.`);
      let found=0,ended=false;
      const names=new Set();
      for (let r=spec.start;r<spec.start+30;r++) {
        const name=cellText(sheet,spec.nameCol,r);
        if (name==='합계') { ended=true; break; }
        if (!name) continue;
        if (names.has(name)) throw new Error(`'${spec.sheet}'에 담당자 '${name}'의 목표가 중복됩니다.`);
        names.add(name);
        const c=column(sheet,spec.valueCol,r);
        if (!c||c.t==='e'||typeof c.v!=='number'||!Number.isFinite(c.v)||c.v<0) throw new Error(`'${spec.sheet}' ${spec.valueCol}${r} 목표 수량을 확인해 주세요.`);
        const key=JSON.stringify([name,spec.product,spec.detail,spec.unit]);
        const goal=collected.get(key)||{managerName:name,product:spec.product,detail:spec.detail,targetUnit:spec.unit,target:0,goalScopeAll:!!spec.allDetails,sourceSheets:[]};
        goal.target+=c.v;
        goal.sourceSheets.push(spec.sheet);
        collected.set(key,goal);
        found++;
      }
      if (!found||!ended) throw new Error(`'${spec.sheet}'의 담당자별 목표 또는 합계 행을 찾지 못했습니다.`);
    }
    return [...collected.values()];
  }
  function initialMappings(rows) {
    const mappings = new Map();
    for (const row of rows) if (!mappings.has(row.sourceKey)) mappings.set(row.sourceKey,{product:row.product,detail:row.detail});
    return mappings;
  }
  function mappingMarkup(rows,mappings) {
    const keys = [...new Set(rows.map(row=>row.sourceKey))];
    return `<h3>엑셀 품목 연결</h3><p class="panel-sub">자두·모히또·딸기톡은 톡소다(병)으로 자동 연결됩니다. 필요하면 미리보기에서 품목을 변경할 수 있습니다.</p><div class="tablewrap"><table><thead><tr><th>엑셀 시트</th><th>엑셀 세부항목</th><th>포털 품목</th><th>포털 세부품목</th></tr></thead><tbody>${keys.map((key,index)=>{const row=rows.find(item=>item.sourceKey===key),mapping=mappings.get(key)||{};return `<tr><td>${escape(row.sourceSheet)}</td><td>${escape(row.sourceVariant)}</td><td><select data-map-product="${index}" aria-label="${escape(row.sourceSheet+' '+row.sourceVariant+' 포털 품목')}"><option value="">선택하세요</option>${products.map(product=>`<option value="${escape(product)}" ${mapping.product===product?'selected':''}>${escape(product)}</option>`).join('')}</select></td><td><select data-map-detail="${index}" aria-label="${escape(row.sourceSheet+' '+row.sourceVariant+' 포털 세부품목')}"></select></td></tr>`}).join('')}</tbody></table></div>`;
  }
  function previewMarkup(rows) {
    return `<h3>일자별 실적 미리보기</h3><p class="panel-sub">본 환산은 엑셀에 명시된 기준만 반영하며, 그 외 본 수량은 미확인으로 표시됩니다.</p><div class="tablewrap"><table><thead><tr><th>엑셀 품목</th><th>담당자</th><th>일자</th><th class="num">박스</th><th class="num">본</th></tr></thead><tbody>${rows.map((row,index)=>`<tr><td>${escape(row.sourceSheet)} · ${escape(row.sourceVariant)}</td><td><input data-row="${index}" data-field="managerName" aria-label="담당자 ${index+1}" value="${escape(row.managerName)}"></td><td><input data-row="${index}" data-field="date" type="date" aria-label="일자 ${index+1}" value="${escape(row.date)}"></td><td><input data-row="${index}" data-field="quantity" type="number" min="0" step="any" aria-label="박스 ${index+1}" value="${escape(row.quantity)}"></td><td><input data-row="${index}" data-field="quantityBottle" type="number" min="0" step="any" aria-label="본 ${index+1}" placeholder="${row.quantityBottle==null?'미확인':''}" value="${row.quantityBottle==null?'':escape(row.quantityBottle)}"></td></tr>`).join('')}</tbody></table></div>`;
  }
  function goalPreviewMarkup(goals,month) {
    return `<h3>${escape(month)} 월 목표 미리보기</h3><p class="panel-sub">담금주는 본, 나머지는 박스 기준입니다. 자두·모히또·딸기톡 목표는 톡소다 병으로 합산합니다. 월 표기가 없는 시트는 선택한 조회 월로 적용됩니다. 기존 직접 입력 목표와 겹치는 항목은 기존 목표를 유지합니다. 아래 실적 품목 연결을 변경해도 목표의 품목은 변경되지 않습니다.</p><div class="tablewrap"><table><thead><tr><th>담당자</th><th>품목</th><th>세부품목</th><th>목표</th><th>단위</th><th>엑셀 시트</th></tr></thead><tbody>${goals.map(g=>`<tr><td>${escape(g.managerName)}</td><td>${escape(g.product)}</td><td>${escape(g.detail||'전체')}</td><td class="num">${g.target.toLocaleString('ko-KR')}</td><td>${escape(g.targetUnit)}</td><td>${escape(g.sourceSheets.join(', '))}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function setup() {
    const host = $('#promotionManagerPage');
    if (!host || !window.XLSX || !window.importPromotionWorkbookBatch) return;
    const admin = sessionStorage.getItem('moa-role') === 'admin';
    const section = document.createElement('section');
    section.className = 'panel';
    section.id = 'promotionWorkbookPanel';
    section.hidden = !admin;
    section.innerHTML = '<h2>엑셀로 자동 입력</h2><p class="panel-sub">선택한 조회 월의 일자별 실적과 목표를 가져옵니다. 목표표의 월이 조회 월과 다른 경우 저장하지 않습니다. 월 표기가 없는 목표표는 조회 월에 적용하므로 확인해 주세요. 재업로드 시 엑셀 입력만 교체하고 직접 입력 자료는 보존합니다.</p><p class="panel-sub">본 환산 기준: 담금주(5L 2본, 3.6L 4본, 1.8L 8본), 매실마을(20본), 가을국화·자두·모히또·딸기톡(12본). 대용량·블루문·톡소다캔은 본 환산을 엑셀에서 확인할 수 없어 미확인으로 둡니다.</p><label>엑셀 파일 (.xlsx)<input id="promotionWorkbookFile" type="file" accept=".xlsx"></label><div class="actions"><button id="promotionWorkbookRead" class="btn" type="button">미리보기</button><button id="promotionWorkbookSave" class="btn primary" type="button" hidden>확인 후 저장</button></div><div id="promotionWorkbookStatus" class="status" role="status"></div><div id="promotionWorkbookPreview"></div>';
    host.insertBefore(section,host.querySelector('#promotionPerformancePanel'));
    const quantity = $('#promotionPerformanceQuantity');
    quantity.closest('label').firstChild.textContent = '수량 (박스)';
    quantity.closest('label').insertAdjacentHTML('afterend','<label>수량 (본)<input id="promotionPerformanceBottleQuantity" type="number" min="0" step="any" placeholder="미확인일 경우 비워 두세요"></label>');
    $('#promotionPerformancePanel .panel-sub').textContent='목표 단위에 맞는 수량으로 달성률을 계산합니다. 본 환산이 불확실할 경우 본 수량을 비워 두세요.';
    const headers = $('#promotionPerformanceRows').closest('table').querySelector('thead tr');
    headers.children[4].textContent = '실적 (박스)';
    headers.children[4].insertAdjacentHTML('afterend','<th class="num">실적 (본)</th>');
    headers.children[6].textContent = '월 목표';
    const formPanel = $('#promotionGoalPanel');
    formPanel.querySelector('.panel-sub').textContent='직접 입력하는 목표는 박스 단위입니다. 엑셀에서 가져온 담금주 목표는 본 단위로 표시됩니다.';
    $('#promotionPersonRows').closest('.panel').querySelector('.panel-sub').textContent='목표 단위별 실적과 달성률입니다. 본과 박스가 섞인 전체 달성률은 계산하지 않습니다.';
    $('#performanceProductSummary .panel-sub').textContent='선택한 월의 같은 단위 목표와 해당 실적을 합산합니다. 본과 박스가 섞인 달성률은 계산하지 않습니다.';
    formPanel.querySelector('form label:last-of-type').firstChild.textContent = '월 목표량 (박스)';
    formPanel.querySelector('thead th:nth-child(4)').textContent = '월 목표량';
    formPanel.querySelector('thead th:nth-child(5)').textContent = '현재 실적';
    const file = $('#promotionWorkbookFile'), status = $('#promotionWorkbookStatus'), preview = $('#promotionWorkbookPreview'), save = $('#promotionWorkbookSave');
    let draft = null, mappings = null;
    function clear() { draft=null; mappings=null; preview.innerHTML=''; save.hidden=true; status.textContent=''; }
    file.addEventListener('change',clear);
    $('#performanceMonth').addEventListener('change',clear);
    $('#promotionWorkbookRead').addEventListener('click',async()=>{
      clear();
      try {
        const month = $('#performanceMonth').value;
        if (!month) throw new Error('먼저 조회 월을 선택해 주세요.');
        if (!file.files.length || !/\.xlsx$/i.test(file.files[0].name)) throw new Error('.xlsx 엑셀 파일을 선택해 주세요.');
        if (file.files[0].size > 25*1024*1024) throw new Error('파일 크기는 25MB 이하여야 합니다.');
        status.textContent='엑셀을 읽고 있습니다…';
        await new Promise(resolve=>setTimeout(resolve,0));
        const workbook = XLSX.read(await file.files[0].arrayBuffer(),{type:'array',sheetRows:10000});
        draft = {month,rows:parseWorkbook(workbook,month),goals:parseGoals(workbook,month)};
        mappings = initialMappings(draft.rows);
        preview.innerHTML = goalPreviewMarkup(draft.goals,month)+mappingMarkup(draft.rows,mappings)+previewMarkup(draft.rows);
        for (const [index,row] of draft.rows.entries()) {
          if (row.quantityBottle==null) continue;
          const factor=row.quantityBottle/row.quantity;
          const boxes=preview.querySelector(`[data-row="${index}"][data-field="quantity"]`);
          const bottles=preview.querySelector(`[data-row="${index}"][data-field="quantityBottle"]`);
          boxes.addEventListener('input',()=>{bottles.value=boxes.value===''?'':String(Number(boxes.value)*factor)});
        }
        const mappingKeys = [...mappings.keys()];
        for (const [index,key] of mappingKeys.entries()) {
          const productSelect = preview.querySelector(`[data-map-product="${index}"]`);
          const detailSelect = preview.querySelector(`[data-map-detail="${index}"]`);
          function updateDetails(selected=mappings.get(key)?.detail||'') {
            const options = details[productSelect.value]||[];
            detailSelect.innerHTML='<option value="">'+(options.length?'선택하세요':'해당 없음')+'</option>'+options.map(item=>`<option value="${escape(item)}" ${item===selected?'selected':''}>${escape(item)}</option>`).join('');
            detailSelect.disabled=!options.length;
            detailSelect.required=options.length>0;
            detailSelect.value=selected;
            mappings.set(key,{product:productSelect.value,detail:detailSelect.value});
          }
          updateDetails();
          productSelect.addEventListener('change',()=>updateDetails(''));
          detailSelect.addEventListener('change',()=>mappings.set(key,{product:productSelect.value,detail:detailSelect.value}));
        }
        save.hidden=false;
        const emptySheets=sources.filter(source=>!draft.rows.some(row=>row.sourceSheet===source.sheet)).map(source=>source.sheet);
        status.textContent=`실적 ${draft.rows.length}건, 목표 ${draft.goals.length}건입니다. 조회 월과 목표·품목 연결을 확인하세요.${emptySheets.length?` 해당 월 판매내역이 없는 시트: ${emptySheets.join(', ')}.`:''}`;
      } catch(error) { status.textContent='읽기 실패: '+error.message; }
    });
    save.addEventListener('click',async()=>{
      if (!draft || sessionStorage.getItem('moa-role')!=='admin') return;
      try {
        for (const input of preview.querySelectorAll('[data-row]')) {
          const row = draft.rows[Number(input.dataset.row)], field=input.dataset.field, raw=input.value.trim();
          if (field==='managerName'&&!raw) throw new Error(`${Number(input.dataset.row)+1}번째 행의 담당자를 입력해 주세요.`);
          if (field==='date'&&(!/^\d{4}-\d{2}-\d{2}$/.test(raw)||raw.slice(0,7)!==draft.month)) throw new Error(`${Number(input.dataset.row)+1}번째 행의 일자가 조회 월과 다릅니다.`);
          if (field==='quantity'||field==='quantityBottle') {
            if (raw!==''&&(!Number.isFinite(Number(raw))||Number(raw)<0)) throw new Error(`${Number(input.dataset.row)+1}번째 행의 ${field==='quantity'?'박스':'본'} 수량을 확인해 주세요.`);
            row[field]=raw===''?(field==='quantityBottle'?null:0):Number(raw);
          } else row[field]=raw;
        }
        const keys=[...mappings.keys()];
        for (const [index,key] of keys.entries()) {
          const product=preview.querySelector(`[data-map-product="${index}"]`).value;
          const detail=preview.querySelector(`[data-map-detail="${index}"]`).value;
          const mapping={product,detail};
          mappings.set(key,mapping);
          if (!mapping.product) throw new Error(`‘${key.replace(':',' / ')}’을(를) 연결할 포털 품목을 선택해 주세요.`);
          if ((details[mapping.product]||[]).length&&!mapping.detail) throw new Error(`‘${key.replace(':',' / ')}’의 세부품목을 선택해 주세요.`);
        }
        const batch=draft.rows.map((row,index)=>{
          const mapping=mappings.get(row.sourceKey);
          return {...row,id:`promo-wb:${draft.month}:${row.sourceSheet}:${row.sourceRow}:${index}`,recordType:'promotionWorkbook',importMonth:draft.month,managerType:'판촉매니저',product:mapping.product,detail:mapping.detail,quantity:row.quantity,quantityBottle:row.quantityBottle};
        });
        if (!batch.length && !confirm('선택한 월의 일자별 실적이 없습니다. 저장하면 이 월에 기존 엑셀로 등록한 실적이 삭제됩니다. 계속할까요?')) return;
        if (window.parent.portalPerformanceDiffVersion!==1) throw new Error('포털 업데이트가 필요합니다. 포털을 새로고침한 뒤 다시 시도해 주세요.');
        save.disabled=true;
        status.textContent='클라우드에 저장 중입니다…';
        const result=await window.importPromotionWorkbookBatch(draft.month,batch,draft.goals);
        status.textContent=`실적 ${batch.length}건, 목표 ${result.saved}건을 클라우드에 저장했습니다.${result.conflicts.length?` 기존 직접 입력 목표 유지: ${result.conflicts.join(', ')}`:''}`;
        preview.innerHTML='';save.hidden=true;draft=null;
      } catch(error) { status.textContent='저장 실패: '+error.message; }
      finally { save.disabled=false; }
    });
  }
  setup();
})();
