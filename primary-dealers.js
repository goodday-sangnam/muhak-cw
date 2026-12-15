(() => {
  'use strict';
  const key = 'moa-annual-sales-v1';
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = value => Number(value || 0).toLocaleString('ko-KR');
  const pct = (value, target) => target > 0 ? (value / target * 100).toFixed(1) + '%' : '-';
  const makeId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const today = () => {
    const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const get = type => parts.find(part => part.type === type).value;
    return `${get('year')}-${get('month')}-${get('day')}`;
  };
  const read = storageKey => {
    const rows = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (!Array.isArray(rows)) throw new Error('거래처 자료 형식이 올바르지 않습니다.');
    return rows;
  };
  const write = rows => {
    localStorage.setItem(key,JSON.stringify(rows));
    window.dispatchEvent(new Event('dealer-data-changed'));
  };
  const isAdmin = () => sessionStorage.getItem('moa-role') === 'admin';
  const find = (rows,type,id) => rows.find(row => row.recordType === type && row.id === id);
  const weekOf = date => {
    const [year,month,day] = date.split('-').map(Number);
    const offset = (new Date(Date.UTC(year,month-1,1)).getUTCDay()+6)%7;
    return Math.floor((day-1+offset)/7)+1;
  };
  const first = $('#primaryDealerPage');
  const head = first.querySelector('.head');
  head.querySelector('.sub').textContent = '병소주 판매량을 일자별로 입력하면 월별·주차별 합계와 월 목표 대비 진도율이 계산됩니다.';
  head.querySelector('#dealerYearFilter').hidden = true;
  const old = document.createElement('details');
  old.className = 'panel';
  old.hidden = true;
  while (head.nextElementSibling) old.appendChild(head.nextElementSibling);
  first.insertAdjacentHTML('beforeend',`
    <div class="panel"><div class="form-grid"><label>조회 기준일<input id="pdDate" type="date" required></label><label>일자별 조회 주차<select id="pdWeek"></select></label></div><p class="panel-sub">선택한 날짜까지의 실적입니다. 주차는 월요일부터 일요일까지이며, 월이 바뀌면 1주차부터 시작합니다. 단위: 본</p></div>
    <section id="pdAdmin" hidden>
      <details class="panel"><summary><strong>거래처 등록·수정</strong></summary>
        <form id="pdAccountForm"><input type="hidden" id="pdAccountId"><div class="form-grid"><label>지역<input id="pdRegion" required></label><label>담당자<input id="pdManager" required></label><label>거래처<input id="pdName" required></label></div><div class="actions"><button type="button" class="btn" id="pdAccountReset">입력 초기화</button><button class="btn primary">거래처 저장</button></div><div class="status" id="pdAccountStatus" role="status"></div></form>
      </details>
      <details class="panel"><summary><strong>거래처별 월 목표 설정</strong></summary><p class="panel-sub">조회 기준일이 속한 월의 목표입니다. 같은 거래처의 목표를 다시 저장하면 수정됩니다.</p>
        <form id="pdGoalForm"><div class="form-grid"><label>거래처<select id="pdGoalAccount" required></select></label><label>월 판매 목표 (본)<input id="pdGoalValue" type="number" min="0" step="1" required></label></div><div class="actions"><button class="btn primary">목표 저장</button></div><div class="status" id="pdGoalStatus" role="status"></div></form>
      </details>
      <section class="panel"><div class="section-head"><div><h2 id="pdDailyTitle">일일 병소주 판매 등록</h2><div class="panel-sub">거래처별 하루 판매량을 입력하세요. 같은 날짜의 자료는 목록에서 수정할 수 있습니다.</div></div></div>
        <form id="pdDailyForm"><input id="pdDailyId" type="hidden"><div class="form-grid"><label>거래처<select id="pdDailyAccount" required></select></label><label>일자<input id="pdDailyDate" type="date" required></label><label>일일 판매량 (본)<input id="pdQuantity" type="number" min="0" step="1" required></label></div><div class="actions"><button type="button" class="btn" id="pdDailyReset">입력 초기화</button><button class="btn primary">실적 저장</button></div><div class="status" id="pdDailyStatus" role="status"></div></form>
      </section>
    </section>
    <section class="panel tablepanel"><div class="tablehead"><div><h2>영업일수 및 표준 진도율</h2><div class="panel-sub">매출 관리에 입력한 같은 기준일의 영업일수를 사용합니다.</div></div></div><div class="tablewrap"><table><thead><tr><th>기준일</th><th class="num">누적 근무일수</th><th class="num">총 영업일수</th><th class="num">표준 진도율</th></tr></thead><tbody id="pdWorkRows"></tbody></table></div></section>
    <section class="panel tablepanel"><div class="tablehead"><div><h2>1차 거래처 병소주 판매 현황</h2><div class="panel-sub">월 진도율 = 기준월 누계 ÷ 거래처별 월 목표. 선택 주 합계는 조회 주차의 일자별 합계입니다.</div></div></div><div class="tablewrap"><table><thead id="pdTableHead"></thead><tbody id="pdTableRows"></tbody></table></div></section>
    <section class="panel tablepanel"><div class="tablehead"><h2>일일 판매 입력 내역</h2></div><div class="tablewrap"><table><thead><tr><th>일자</th><th>지역</th><th>담당자</th><th>거래처</th><th class="num">판매량 (본)</th><th class="admin-column">작업</th></tr></thead><tbody id="pdDailyRows"></tbody></table></div></section>
  `);
  first.appendChild(old);
  function accountReset() {
    $('#pdAccountForm').reset(); $('#pdAccountId').value = ''; $('#pdAccountStatus').textContent = '';
  }
  function dailyReset() {
    $('#pdDailyForm').reset(); $('#pdDailyId').value = ''; $('#pdDailyDate').value = $('#pdDate').value;
    $('#pdDailyTitle').textContent = '일일 병소주 판매 등록'; $('#pdDailyStatus').textContent = '';
  }
  function weeks(reset) {
    const date = $('#pdDate').value, current = weekOf(date), previous = $('#pdWeek').value;
    $('#pdWeek').innerHTML = Array.from({length:current},(_,i) => `<option value="${i+1}">${i+1}주차</option>`).join('');
    $('#pdWeek').value = reset ? String(current) : previous;
    if (!$('#pdWeek').value) $('#pdWeek').value = String(current);
  }
  function render() {
    const rows = read(key), date = $('#pdDate').value, month = date.slice(0,7), year = date.slice(0,4), week = Number($('#pdWeek').value);
    const accounts = rows.filter(r => r.recordType === 'primaryDealer').sort((a,b) => a.region.localeCompare(b.region,'ko') || a.manager.localeCompare(b.manager,'ko') || a.name.localeCompare(b.name,'ko'));
    const goals = rows.filter(r => r.recordType === 'primaryDealerGoal' && r.month === month);
    const daily = rows.filter(r => r.recordType === 'primaryDealerDaily' && r.date?.startsWith(year+'-') && r.date <= date);
    const sum = list => list.reduce((total,row) => total + Number(row.quantity || 0),0);
    $('#pdAdmin').hidden = !isAdmin();
    for (const selector of ['#pdGoalAccount','#pdDailyAccount']) {
      const control = $(selector), selected = control.value;
      control.innerHTML = '<option value="">거래처를 선택하세요</option>'+accounts.map(account => `<option value="${esc(account.id)}">${esc(account.region)} · ${esc(account.manager)} · ${esc(account.name)}</option>`).join('');
      control.value = selected;
    }
    const workRows = read('moa-product-sales-v1'), work = workRows.find(r => r.recordType === 'revenueMonth' && r.month === month), elapsed = workRows.find(r => r.recordType === 'revenueDay' && r.date === date);
    $('#pdWorkRows').innerHTML = `<tr><td>${esc(date)}</td><td class="num">${elapsed ? fmt(elapsed.elapsed) : '-'}</td><td class="num">${work ? fmt(work.workdays) : '-'}</td><td class="num">${elapsed && work ? pct(elapsed.elapsed,work.workdays) : '-'}</td></tr>`;
    const days = Array.from({length:Number(date.slice(8,10))},(_,i)=>`${month}-${String(i+1).padStart(2,'0')}`).filter(day=>weekOf(day)===week);
    const weekCount = weekOf(date);
    $('#pdTableHead').innerHTML = `<tr><th>지역</th><th>담당자</th><th>거래처</th><th class="num">거래처별 월 목표</th>${Array.from({length:12},(_,i)=>`<th class="num">${i+1}월</th>`).join('')}${Array.from({length:weekCount},(_,i)=>`<th class="num">${i+1}주차</th>`).join('')}${days.map(day=>`<th class="num">${esc(day.slice(5).replace('-','/'))}</th>`).join('')}<th class="num">선택 주 합계</th><th class="num">월 진도율</th><th class="admin-column" ${isAdmin()?'':'hidden'}>작업</th></tr>`;
    function summary(group) {
      const ids = new Set(group.map(account => account.id)), entries = daily.filter(row => ids.has(row.accountId)), targets = goals.filter(row => ids.has(row.accountId));
      const target = targets.reduce((n,row)=>n+Number(row.target||0),0), monthly = Array.from({length:12},(_,i)=>sum(entries.filter(row=>Number(row.date.slice(5,7))===i+1))), current = entries.filter(row=>row.date.startsWith(month+'-')), weekly = Array.from({length:weekCount},(_,i)=>sum(current.filter(row=>weekOf(row.date)===i+1))), byDay = days.map(day=>sum(current.filter(row=>row.date===day)));
      return {hasGoal:targets.length>0,target,monthly,weekly,byDay,weekTotal:sum(current.filter(row=>weekOf(row.date)===week)),monthTotal:sum(current)};
    }
    function cells(data) {
      return `<td class="num">${data.hasGoal?fmt(data.target):'-'}</td>${data.monthly.map(n=>`<td class="num">${fmt(n)}</td>`).join('')}${data.weekly.map(n=>`<td class="num">${fmt(n)}</td>`).join('')}${data.byDay.map(n=>`<td class="num">${fmt(n)}</td>`).join('')}<td class="num">${fmt(data.weekTotal)}</td><td class="num">${pct(data.monthTotal,data.target)}</td>`;
    }
    function action(kind,id,label) { return `<button type="button" class="btn${label==='삭제'?' delete':''}" data-pd-action="${kind}" data-id="${esc(id)}">${label}</button>`; }
    const sections = new Map();
    for (const account of accounts) {
      const groupKey = JSON.stringify([account.region,account.manager]);
      if (!sections.has(groupKey)) sections.set(groupKey,[]);
      sections.get(groupKey).push(account);
    }
    let markup = '';
    for (const group of sections.values()) {
      for (const account of group) {
        const target = goals.find(goal=>goal.accountId===account.id);
        markup += `<tr><td>${esc(account.region)}</td><td>${esc(account.manager)}</td><td>${esc(account.name)}</td>${cells(summary([account]))}<td class="admin-column" ${isAdmin()?'':'hidden'}><div class="bulk-action-group">${action('editAccount',account.id,'수정')} ${action('deleteAccount',account.id,'삭제')}</div>${target?`<div class="bulk-action-group">${action('editGoal',target.id,'목표 수정')} ${action('deleteGoal',target.id,'목표 삭제')}</div>`:''}</td></tr>`;
      }
      markup += `<tr><td>${esc(group[0].region)}</td><td>${esc(group[0].manager)}</td><td><strong>소계</strong></td>${cells(summary(group))}<td class="admin-column" ${isAdmin()?'':'hidden'}>-</td></tr>`;
    }
    if (accounts.length) markup += `<tr><td colspan="3"><strong>지점 합계</strong></td>${cells(summary(accounts))}<td class="admin-column" ${isAdmin()?'':'hidden'}>-</td></tr>`;
    $('#pdTableRows').innerHTML = markup || `<tr><td class="empty" colspan="${19+weekCount+days.length}">등록된 1차 거래처가 없습니다.</td></tr>`;
    const accountMap = new Map(accounts.map(account=>[account.id,account]));
    const currentEntries = daily.filter(row=>row.date.startsWith(month+'-')).sort((a,b)=>b.date.localeCompare(a.date));
    $('#pdDailyRows').innerHTML = currentEntries.length ? currentEntries.map(row=>{
      const account = accountMap.get(row.accountId);
      return `<tr><td>${esc(row.date)}</td><td>${esc(account?.region||'-')}</td><td>${esc(account?.manager||'-')}</td><td>${esc(account?.name||'삭제된 거래처')}</td><td class="num">${fmt(row.quantity)}</td><td class="admin-column" ${isAdmin()?'':'hidden'}>${action('editDaily',row.id,'수정')} ${action('deleteDaily',row.id,'삭제')}</td></tr>`;
    }).join('') : '<tr><td class="empty" colspan="6">선택한 월의 일일 실적이 없습니다.</td></tr>';
    window.renderDealerWorkbook?.();
  }
  $('#pdDate').value = today(); weeks(true); dailyReset(); render();
  $('#pdDate').addEventListener('change',()=>{
    if (!$('#pdDate').value) return;
    weeks(true); dailyReset(); $('#pdGoalForm').reset(); $('#pdGoalStatus').textContent = ''; render();
  });
  $('#pdWeek').addEventListener('change',render);
  $('#pdAccountReset').addEventListener('click',accountReset);
  $('#pdDailyReset').addEventListener('click',dailyReset);
  $('#pdAccountForm').addEventListener('submit',event=>{
    event.preventDefault(); if (!isAdmin()) return;
    const region=$('#pdRegion').value.trim(),manager=$('#pdManager').value.trim(),name=$('#pdName').value.trim(),editing=$('#pdAccountId').value,rows=read(key);
    if (!region||!manager||!name) { $('#pdAccountStatus').textContent='지역, 담당자와 거래처를 입력해 주세요.'; return; }
    if (rows.some(r=>r.recordType==='primaryDealer'&&r.id!==editing&&r.region===region&&r.name===name)) { $('#pdAccountStatus').textContent='같은 지역에 등록된 거래처입니다. 기존 거래처를 수정해 주세요.'; return; }
    const existing = editing && find(rows,'primaryDealer',editing);
    if (editing && !existing) { $('#pdAccountStatus').textContent='수정할 거래처가 없습니다. 새로고침해 주세요.'; return; }
    if (existing) Object.assign(existing,{region,manager,name}); else rows.push({id:makeId(),recordType:'primaryDealer',region,manager,name});
    write(rows); accountReset(); $('#pdAccountStatus').textContent='거래처를 저장했습니다.'; render();
  });
  $('#pdGoalForm').addEventListener('submit',event=>{
    event.preventDefault(); if (!isAdmin()) return;
    const accountId=$('#pdGoalAccount').value,month=$('#pdDate').value.slice(0,7),rows=read(key);
    if (!month || !find(rows,'primaryDealer',accountId)) { $('#pdGoalStatus').textContent='조회 기준일과 거래처를 확인해 주세요.'; return; }
    const existing=rows.find(r=>r.recordType==='primaryDealerGoal'&&r.accountId===accountId&&r.month===month),target=Number($('#pdGoalValue').value);
    if (existing) existing.target=target; else rows.push({id:makeId(),recordType:'primaryDealerGoal',accountId,month,target});
    write(rows); $('#pdGoalStatus').textContent='월 목표를 저장했습니다.'; render();
  });
  $('#pdDailyForm').addEventListener('submit',event=>{
    event.preventDefault(); if (!isAdmin()) return;
    const accountId=$('#pdDailyAccount').value,date=$('#pdDailyDate').value,quantity=Number($('#pdQuantity').value),editing=$('#pdDailyId').value,rows=read(key);
    if (!date||!find(rows,'primaryDealer',accountId)) { $('#pdDailyStatus').textContent='거래처와 일자를 확인해 주세요.'; return; }
    if (rows.some(r=>r.recordType==='primaryDealerDaily'&&r.id!==editing&&r.accountId===accountId&&r.date===date)) { $('#pdDailyStatus').textContent='해당 거래처의 일일 실적이 이미 있습니다. 목록에서 수정해 주세요.'; return; }
    const existing=editing&&find(rows,'primaryDealerDaily',editing);
    if (editing&&!existing) { $('#pdDailyStatus').textContent='수정할 실적이 없습니다. 새로고침해 주세요.'; return; }
    if (existing) Object.assign(existing,{accountId,date,quantity}); else rows.push({id:makeId(),recordType:'primaryDealerDaily',accountId,date,quantity});
    const previousMonth=$('#pdDate').value.slice(0,7);
    write(rows); $('#pdDate').value=date; weeks(true); dailyReset();
    if (previousMonth!==date.slice(0,7)) { $('#pdGoalForm').reset(); $('#pdGoalStatus').textContent=''; }
    $('#pdDailyStatus').textContent='일일 판매량을 저장했습니다.'; render();
  });
  first.addEventListener('click',async event=>{
    const button=event.target.closest('[data-pd-action]'); if (!button||!isAdmin()) return;
    const action=button.dataset.pdAction,id=button.dataset.id,rows=read(key),type=action.endsWith('Account')?'primaryDealer':action.endsWith('Goal')?'primaryDealerGoal':'primaryDealerDaily',item=find(rows,type,id);
    if (!item) { alert('해당 자료를 찾을 수 없습니다. 새로고침해 주세요.'); return; }
    if (action==='deleteAccount') {
      if (rows.some(r=>['primaryDealerGoal','primaryDealerDaily'].includes(r.recordType)&&r.accountId===id)) { alert('연결된 월 목표 또는 일일 실적이 있어 거래처를 삭제할 수 없습니다.'); return; }
      if (!confirm('이 거래처를 삭제할까요?')) return;
      try {
        if (window.parent===window||typeof window.parent.portalDeleteRecords!=='function') throw new Error('공유 포털을 새로고침해 주세요.');
        await window.parent.portalDeleteRecords(key,[id],true);
        window.dispatchEvent(new CustomEvent('portal-bulk-deleted',{detail:{key,ids:[id]}}));
      } catch(error) { alert('삭제 실패: '+error.message); }
    } else if (action==='deleteDaily') {
      if (!confirm('이 일일 판매 실적을 삭제할까요?')) return;
      write(rows.filter(r=>r.id!==id)); render();
    } else if (action==='deleteGoal') {
      if (!confirm('이 달의 거래처 목표를 삭제할까요?')) return;
      write(rows.filter(r=>r.id!==id)); render();
    } else if (action==='editAccount') {
      $('#pdAccountId').value=id; $('#pdRegion').value=item.region; $('#pdManager').value=item.manager; $('#pdName').value=item.name; $('#pdAccountForm').closest('details').open=true; $('#pdAccountForm').scrollIntoView({behavior:'smooth'});
    } else if (action==='editGoal') {
      $('#pdGoalAccount').value=item.accountId; $('#pdGoalValue').value=item.target; $('#pdGoalForm').closest('details').open=true; $('#pdGoalForm').scrollIntoView({behavior:'smooth'});
    } else if (action==='editDaily') {
      $('#pdDailyId').value=id; $('#pdDailyAccount').value=item.accountId; $('#pdDailyDate').value=item.date; $('#pdQuantity').value=item.quantity; $('#pdDailyTitle').textContent='일일 병소주 판매 수정'; $('#pdDailyForm').scrollIntoView({behavior:'smooth'});
    }
  });
  $('#loginForm').addEventListener('submit',render);
  window.addEventListener('revenue-data-changed',render);
  window.addEventListener('portal-bulk-deleted',event=>{
    if (event.detail.key!==key) return;
    if (event.detail.ids.includes($('#pdAccountId').value)) accountReset();
    if (event.detail.ids.includes($('#pdDailyId').value)) dailyReset();
    render();
  });
})();
