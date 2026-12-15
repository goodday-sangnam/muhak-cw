(() => {
  'use strict';
  const key = 'moa-product-sales-v1';
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = value => Number(value || 0).toLocaleString('ko-KR', {maximumFractionDigits: 2});
  const pct = (value, target) => target > 0 ? (value / target * 100).toFixed(1) + '%' : '-';
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const today = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const part = name => parts.find(x => x.type === name).value;
    return `${part('year')}-${part('month')}-${part('day')}`;
  };
  const catalog = {
    '병소주': ['좋은데이','좋은데이(장례식장)','부산갈매기','청춘','화이트','좋은데이1929','생강','민트초코','블루','사과','석류','파인','레몬','유자','모히또','딸기','깔라만시','톡소다'],
    '소용량 페트': ['좋은데이 0.2PET','화이트 0.2PET','좋은데이 0.36PET','화이트 0.36PET','좋은데이 0.45PET','좋은데이 0.64PET','화이트 0.64PET'],
    '1.8PET': ['좋은데이 1.8PET','화이트 1.8PET'],
    '매실마을': ['매실마을'],
    '가을국화': ['가을국화'],
    '담금제품': ['담금주 1.8L(25도)','담금주 1.8L','담금주 3.6L','담금주 5L'],
    '캔제품': ['톡소다 자두','톡소다 히비스커스','톡소다 레몬블랙티','톡소다 애플시나몬','톡소다 자몽허니블랙티'],
    '블루문': ['블루문 0.33(업소)','블루문 0.33캔','블루문 0.5캔']
  };
  const page = $('#page-revenue');
  const legacy = document.createElement('details');
  legacy.className = 'panel';
  legacy.hidden = true;
  const head = page.querySelector('.head');
  head.querySelector('.sub').textContent = '일별 실적을 입력하면 선택한 날짜까지의 월 누계와 달성률이 자동 계산됩니다.';
  while (head.nextElementSibling) legacy.appendChild(head.nextElementSibling);
  page.insertAdjacentHTML('beforeend', `
    <div class="panel"><div class="form-grid"><label>조회 기준일<input id="revDate" type="date" required></label></div><p class="panel-sub">해당 일자와 그 달의 기준일까지 입력한 실적을 표시합니다. 순매출 단위: 천원, 판매량 단위: 본</p></div>
    <section id="revAdmin" hidden>
      <details class="panel"><summary><strong>영업일수 및 사전발주 입력</strong></summary>
        <form id="revSettingsForm"><div class="form-grid"><label>총 영업일수 (선택 월)<input id="revWorkdays" type="number" min="1" max="31" step="1" required></label><label>누적 근무일수 (기준일)<input id="revElapsed" type="number" min="0" max="31" step="1" required></label><label>명일 사전발주 (본, 농협 포함)<input id="revOrders" type="number" min="0" step="1" required></label></div><div class="actions"><button class="btn primary">저장</button></div><div class="status" id="revSettingsStatus" role="status"></div></form>
      </details>
      <details class="panel"><summary><strong>품목별 월 목표 설정</strong></summary>
        <p class="panel-sub">조회 기준일에 해당하는 월의 목표입니다. 같은 품목을 다시 저장하면 목표가 수정됩니다.</p>
        <form id="revProductGoalForm"><div class="form-grid"><label>구분<select id="revGoalGroup" required></select></label><label>품목<input id="revGoalProduct" list="revGoalOptions" required><datalist id="revGoalOptions"></datalist></label><label>월 순매출 목표 (천원)<input id="revGoalNet" type="number" min="0" step="0.01" required></label><label>월 판매 목표 (본)<input id="revGoalQty" type="number" min="0" step="1" required></label></div><div class="actions"><button class="btn primary">목표 저장</button></div><div class="status" id="revProductGoalStatus" role="status"></div></form>
      </details>
      <details class="panel"><summary><strong>담당자별 월 목표 설정</strong></summary>
        <p class="panel-sub">조회 기준일에 해당하는 월의 목표입니다. 같은 이름을 다시 저장하면 목표가 수정됩니다.</p>
        <form id="revManagerGoalForm"><div class="form-grid"><label>담당자<input id="revGoalManager" required></label><label>월 순매출 목표 (천원)<input id="revManagerNet" type="number" min="0" step="0.01" required></label><label>월 판매 목표 (본)<input id="revManagerQty" type="number" min="0" step="1" required></label></div><div class="actions"><button class="btn primary">목표 저장</button></div><div class="status" id="revManagerGoalStatus" role="status"></div></form>
      </details>
      <section class="panel"><div class="section-head"><div><h2 id="revDailyTitle">일일 실적 등록</h2><div class="panel-sub">한 번 입력한 실적은 지점, 품목, 담당자 집계에 함께 반영됩니다.</div></div></div>
        <form id="revDailyForm"><input id="revDailyId" type="hidden"><div class="form-grid"><label>일자<input id="revDailyDate" type="date" required></label><label>담당자<input id="revDailyManager" required></label><label>구분<select id="revDailyGroup" required></select></label><label>품목<input id="revDailyProduct" list="revDailyOptions" required><datalist id="revDailyOptions"></datalist></label><label>일일 순매출 (천원)<input id="revDailyNet" type="number" min="0" step="0.01" required></label><label>일일 판매량 (본)<input id="revDailyQty" type="number" min="0" step="1" required></label></div><div class="actions"><button class="btn" type="button" id="revDailyReset">입력 초기화</button><button class="btn primary">실적 저장</button></div><div class="status" id="revDailyStatus" role="status"></div></form>
      </section>
    </section>
    <section class="panel tablepanel"><div class="tablehead"><h2>지점 영업 현황</h2></div><div class="tablewrap"><table><thead><tr><th>기준일</th><th class="num">누적 근무일수</th><th class="num">총 영업일수</th><th class="num">진도율</th><th class="num">명일 사전발주 (본)</th><th class="admin-column">설정 삭제</th></tr></thead><tbody id="revWorkRows"></tbody></table></div></section>
    <section class="panel tablepanel"><div class="tablehead"><h2>지점 품목별 판매 현황</h2></div><div class="tablewrap"><table><thead><tr><th>구분</th><th>품목</th><th class="num">순매출 월 목표</th><th class="num">일일 순매출</th><th class="num">누적 순매출</th><th class="num">달성률</th><th class="num">판매 월 목표</th><th class="num">일일 판매</th><th class="num">누적 판매</th><th class="num">달성률</th><th class="admin-column">목표</th></tr></thead><tbody id="revProductRows"></tbody></table></div></section>
    <section class="panel tablepanel"><div class="tablehead"><div><h2>지점 순매출 및 판매 현황</h2><div class="panel-sub">지점 월 목표는 품목별 목표의 합계입니다. 일일 목표는 월 목표 ÷ 총 영업일수입니다.</div></div></div><div class="tablewrap"><table><thead><tr><th>구분</th><th class="num">월 목표</th><th class="num">월 누계</th><th class="num">월 달성률</th><th class="num">일일 목표</th><th class="num">일일 실적</th><th class="num">일일 달성률</th><th>일일 달성 여부</th></tr></thead><tbody id="revBranchRows"></tbody></table></div></section>
    <section class="panel tablepanel"><div class="tablehead"><h2>담당자별 순매출 및 판매 현황</h2></div><div class="tablewrap"><table><thead><tr><th>담당자</th><th>구분</th><th class="num">월 목표</th><th class="num">월 누계</th><th class="num">월 달성률</th><th class="num">일일 목표</th><th class="num">일일 실적</th><th class="num">일일 달성률</th><th>일일 달성 여부</th><th class="admin-column">목표</th></tr></thead><tbody id="revManagerRows"></tbody></table></div></section>
    <section class="panel tablepanel"><div class="tablehead"><h2>일일 실적 입력 내역</h2></div><div class="tablewrap"><table><thead><tr><th>일자</th><th>담당자</th><th>구분</th><th>품목</th><th class="num">순매출 (천원)</th><th class="num">판매량 (본)</th><th class="admin-column">작업</th></tr></thead><tbody id="revDailyRows"></tbody></table></div></section>
  `);
  page.appendChild(legacy);
  const groupOptions = Object.keys(catalog).map(group => `<option>${esc(group)}</option>`).join('');
  $('#revGoalGroup').innerHTML = $('#revDailyGroup').innerHTML = groupOptions;
  function setOptions(prefix) {
    const group = $(`#rev${prefix}Group`).value;
    $(`#rev${prefix}Options`).innerHTML = (catalog[group] || []).map(item => `<option value="${esc(item)}">`).join('');
  }
  for (const prefix of ['Goal','Daily']) {
    setOptions(prefix);
    $(`#rev${prefix}Group`).addEventListener('change', () => { $(`#rev${prefix}Product`).value = ''; setOptions(prefix); });
  }
  function read() {
    const rows = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(rows)) throw new Error('매출 자료 형식이 올바르지 않습니다.');
    return rows;
  }
  function write(rows) {
    localStorage.setItem(key, JSON.stringify(rows));
    window.dispatchEvent(new Event('revenue-data-changed'));
  }
  const isAdmin = () => sessionStorage.getItem('moa-role') === 'admin';
  const numeric = selector => Number($(selector).value);
  const month = () => $('#revDate').value.slice(0, 7);
  const rowOf = (rows, type, predicate) => rows.find(r => r.recordType === type && predicate(r));
  const upsert = (rows, type, predicate, fields) => {
    const existing = rowOf(rows, type, predicate);
    if (existing) Object.assign(existing, fields);
    else rows.push({id:id(),recordType:type,...fields});
  };
  function settings() {
    const rows = read(), day = $('#revDate').value;
    const config = rowOf(rows, 'revenueMonth', r => r.month === month());
    const daily = rowOf(rows, 'revenueDay', r => r.date === day);
    $('#revWorkdays').value = config?.workdays ?? '';
    $('#revElapsed').value = daily?.elapsed ?? '';
    $('#revOrders').value = daily?.orders ?? '';
  }
  function dailyReset() {
    $('#revDailyForm').reset();
    $('#revDailyId').value = '';
    $('#revDailyDate').value = $('#revDate').value;
    $('#revDailyTitle').textContent = '일일 실적 등록';
    $('#revDailyStatus').textContent = '';
    setOptions('Daily');
  }
  function metricRow(label, target, total, daily, workdays, action = '', manager = null) {
    const dailyTarget = workdays && target > 0 ? target / workdays : null;
    return `<tr>${manager == null ? '' : `<td>${esc(manager)}</td>`}<td>${esc(label)}</td><td class="num">${target == null ? '-' : fmt(target)}</td><td class="num">${fmt(total)}</td><td class="num">${pct(total,target)}</td><td class="num">${dailyTarget == null ? '-' : fmt(dailyTarget)}</td><td class="num">${fmt(daily)}</td><td class="num">${pct(daily,dailyTarget)}</td><td>${dailyTarget == null ? '-' : daily >= dailyTarget ? '달성' : '미달성'}</td>${action}</tr>`;
  }
  function render() {
    const rows = read(), day = $('#revDate').value, currentMonth = month();
    const goals = rows.filter(r => r.recordType === 'revenueProductGoal' && r.month === currentMonth);
    const managerGoals = rows.filter(r => r.recordType === 'revenueManagerGoal' && r.month === currentMonth);
    const daily = rows.filter(r => r.recordType === 'revenueDaily' && r.date?.slice(0,7) === currentMonth && r.date <= day);
    const config = rowOf(rows, 'revenueMonth', r => r.month === currentMonth);
    const dayInfo = rowOf(rows, 'revenueDay', r => r.date === day);
    const workdays = config?.workdays || 0;
    const sum = (list, field) => list.reduce((n,r) => n + Number(r[field] || 0), 0);
    const onDay = list => list.filter(r => r.date === day);
    const action = (kind, record) => `<td class="admin-column" ${isAdmin() ? '' : 'hidden'}>${record ? `<button class="btn" type="button" data-rev-edit="${kind}" data-id="${esc(record.id)}">수정</button> <button class="btn delete" type="button" data-rev-delete="${kind}" data-id="${esc(record.id)}">삭제</button>` : '-'}</td>`;
    $('#revAdmin').hidden = !isAdmin();
    $('#revWorkRows').closest('table').querySelector('th.admin-column').hidden = !isAdmin();
    $('#revWorkRows').innerHTML = `<tr><td>${esc(day)}</td><td class="num">${dayInfo ? fmt(dayInfo.elapsed) : '-'}</td><td class="num">${workdays || '-'}</td><td class="num">${dayInfo ? pct(dayInfo.elapsed,workdays) : '-'}</td><td class="num">${dayInfo ? fmt(dayInfo.orders) : '-'}</td><td class="admin-column" ${isAdmin() ? '' : 'hidden'}>${config ? `<span data-bulk-setting="month" data-id="${esc(config.id)}"></span>` : ''}${dayInfo ? `<span data-bulk-setting="day" data-id="${esc(dayInfo.id)}"></span>` : ''}</td></tr>`;
    const products = new Map();
    for (const item of [...goals,...daily]) {
      const k = JSON.stringify([item.group,item.product]);
      if (!products.has(k)) products.set(k, {group:item.group,product:item.product});
    }
    const productRows = [...products.values()].sort((a,b) => a.group.localeCompare(b.group,'ko') || a.product.localeCompare(b.product,'ko'));
    const renderProductRow = (group, product, selectedGoals, entries, goal) =>
      `<tr><td>${esc(group)}</td><td>${esc(product)}</td><td class="num">${selectedGoals.length ? fmt(sum(selectedGoals,'net')) : '-'}</td><td class="num">${fmt(sum(onDay(entries),'net'))}</td><td class="num">${fmt(sum(entries,'net'))}</td><td class="num">${pct(sum(entries,'net'),sum(selectedGoals,'net'))}</td><td class="num">${selectedGoals.length ? fmt(sum(selectedGoals,'qty')) : '-'}</td><td class="num">${fmt(sum(onDay(entries),'qty'))}</td><td class="num">${fmt(sum(entries,'qty'))}</td><td class="num">${pct(sum(entries,'qty'),sum(selectedGoals,'qty'))}</td>${action('productGoal',goal)}</tr>`;
    let previousGroup = '';
    $('#revProductRows').innerHTML = productRows.length ? productRows.map(p => {
      const goal = goals.find(g => g.group === p.group && g.product === p.product);
      const entries = daily.filter(r => r.group === p.group && r.product === p.product);
      let subtotal = '';
      if (previousGroup !== p.group) {
        previousGroup = p.group;
        subtotal = renderProductRow(p.group,'합계',goals.filter(g => g.group === p.group),daily.filter(r => r.group === p.group),null);
      }
      return subtotal + renderProductRow(p.group,p.product,goal ? [goal] : [],entries,goal);
    }).join('') : '<tr><td class="empty" colspan="11">선택한 월에 입력한 품목 목표나 실적이 없습니다.</td></tr>';
    $('#revBranchRows').innerHTML = metricRow('순매출 (천원)',goals.length ? sum(goals,'net') : null,sum(daily,'net'),sum(onDay(daily),'net'),workdays) + metricRow('판매량 (본)',goals.length ? sum(goals,'qty') : null,sum(daily,'qty'),sum(onDay(daily),'qty'),workdays);
    const names = [...new Set([...managerGoals.map(r => r.manager),...daily.map(r => r.manager)])].sort((a,b) => a.localeCompare(b,'ko'));
    $('#revManagerRows').innerHTML = names.length ? names.map(name => {
      const goal = managerGoals.find(g => g.manager === name), entries = daily.filter(r => r.manager === name);
      const managerAction = action('managerGoal',goal);
      return metricRow('순매출 (천원)',goal?.net ?? null,sum(entries,'net'),sum(onDay(entries),'net'),workdays,managerAction,name) +
        metricRow('판매량 (본)',goal?.qty ?? null,sum(entries,'qty'),sum(onDay(entries),'qty'),workdays,managerAction,name);
    }).join('') : '<tr><td class="empty" colspan="10">선택한 월에 입력한 담당자 목표나 실적이 없습니다.</td></tr>';
    $('#revDailyRows').innerHTML = daily.length ? [...daily].sort((a,b) => b.date.localeCompare(a.date)).map(r => `<tr><td>${esc(r.date)}</td><td>${esc(r.manager)}</td><td>${esc(r.group)}</td><td>${esc(r.product)}</td><td class="num">${fmt(r.net)}</td><td class="num">${fmt(r.qty)}</td>${action('daily',r)}</tr>`).join('') : '<tr><td class="empty" colspan="7">기준일까지 입력한 실적이 없습니다.</td></tr>';
    window.renderRevenueWorkbook?.();
  }
  $('#revDate').value = today();
  let selectedMonth = month();
  settings();
  dailyReset();
  render();
  $('#revDate').addEventListener('change', () => {
    if (!$('#revDate').value) return;
    if (month() !== selectedMonth) {
      $('#revProductGoalForm').reset(); setOptions('Goal');
      $('#revManagerGoalForm').reset();
      selectedMonth = month();
    }
    for (const id of ['revSettingsStatus','revProductGoalStatus','revManagerGoalStatus']) $(`#${id}`).textContent = '';
    settings(); dailyReset(); render();
  });
  $('#revSettingsForm').addEventListener('submit', event => {
    event.preventDefault();
    if (!isAdmin()) return;
    const workdays = numeric('#revWorkdays'), elapsed = numeric('#revElapsed');
    if (elapsed > workdays) { $('#revSettingsStatus').textContent = '누적 근무일수는 총 영업일수를 초과할 수 없습니다.'; return; }
    const rows = read(), date = $('#revDate').value, currentMonth = month();
    if (!date) { $('#revSettingsStatus').textContent = '조회 기준일을 선택해 주세요.'; return; }
    if (rows.some(r => r.recordType === 'revenueDay' && r.date?.slice(0,7) === currentMonth && r.date !== date && r.elapsed > workdays)) { $('#revSettingsStatus').textContent = '다른 날짜의 누적 근무일수가 총 영업일수보다 큽니다. 해당 날짜를 먼저 수정해 주세요.'; return; }
    upsert(rows,'revenueMonth',r => r.month === currentMonth,{month:currentMonth,workdays});
    upsert(rows,'revenueDay',r => r.date === date,{date,elapsed,orders:numeric('#revOrders')});
    write(rows); $('#revSettingsStatus').textContent = '영업 현황을 저장했습니다.'; render();
  });
  $('#revProductGoalForm').addEventListener('submit', event => {
    event.preventDefault();
    if (!isAdmin()) return;
    const group = $('#revGoalGroup').value, product = $('#revGoalProduct').value.trim(), currentMonth = month();
    if (!currentMonth || !product) { $('#revProductGoalStatus').textContent = '조회 기준일과 품목을 입력해 주세요.'; return; }
    const rows = read();
    upsert(rows,'revenueProductGoal',r => r.month === currentMonth && r.group === group && r.product === product,{month:currentMonth,group,product,net:numeric('#revGoalNet'),qty:numeric('#revGoalQty')});
    write(rows); $('#revProductGoalStatus').textContent = '품목별 월 목표를 저장했습니다.'; render();
  });
  $('#revManagerGoalForm').addEventListener('submit', event => {
    event.preventDefault();
    if (!isAdmin()) return;
    const manager = $('#revGoalManager').value.trim(), currentMonth = month();
    if (!currentMonth || !manager) { $('#revManagerGoalStatus').textContent = '조회 기준일과 담당자를 입력해 주세요.'; return; }
    const rows = read();
    upsert(rows,'revenueManagerGoal',r => r.month === currentMonth && r.manager === manager,{month:currentMonth,manager,net:numeric('#revManagerNet'),qty:numeric('#revManagerQty')});
    write(rows); $('#revManagerGoalStatus').textContent = '담당자별 월 목표를 저장했습니다.'; render();
  });
  $('#revDailyForm').addEventListener('submit', event => {
    event.preventDefault();
    if (!isAdmin()) return;
    const manager = $('#revDailyManager').value.trim(), product = $('#revDailyProduct').value.trim(), date = $('#revDailyDate').value, editing = $('#revDailyId').value;
    if (!date || !manager || !product) { $('#revDailyStatus').textContent = '일자, 담당자와 품목을 입력해 주세요.'; return; }
    const rows = read(), existing = editing && rowOf(rows,'revenueDaily',r => r.id === editing);
    if (editing && !existing) { $('#revDailyStatus').textContent = '수정할 실적이 없습니다. 다시 불러와 주세요.'; return; }
    const fields = {date,manager,group:$('#revDailyGroup').value,product,net:numeric('#revDailyNet'),qty:numeric('#revDailyQty')};
    if (existing) Object.assign(existing,fields); else rows.push({id:id(),recordType:'revenueDaily',...fields});
    write(rows); $('#revDate').value = date; settings(); dailyReset(); $('#revDailyStatus').textContent = '일일 실적을 저장했습니다.'; render();
  });
  $('#revDailyReset').addEventListener('click',dailyReset);
  page.addEventListener('click', event => {
    const edit = event.target.closest('[data-rev-edit]'), remove = event.target.closest('[data-rev-delete]');
    if ((!edit && !remove) || !isAdmin()) return;
    const button = edit || remove, type = {daily:'revenueDaily',productGoal:'revenueProductGoal',managerGoal:'revenueManagerGoal'}[edit ? edit.dataset.revEdit : remove.dataset.revDelete];
    const rows = read(), record = rowOf(rows,type,r => r.id === button.dataset.id);
    if (!record) { alert('해당 자료를 찾을 수 없습니다. 새로고침해 주세요.'); return; }
    if (remove) {
      if (!confirm('선택한 자료를 삭제할까요?')) return;
      write(rows.filter(r => r.id !== record.id)); render(); return;
    }
    if (type === 'revenueDaily') {
      $('#revDailyId').value = record.id; $('#revDailyDate').value = record.date; $('#revDailyManager').value = record.manager; $('#revDailyGroup').value = record.group; setOptions('Daily'); $('#revDailyProduct').value = record.product; $('#revDailyNet').value = record.net; $('#revDailyQty').value = record.qty; $('#revDailyTitle').textContent = '일일 실적 수정';
      $('#revDailyForm').scrollIntoView({behavior:'smooth'});
    } else if (type === 'revenueProductGoal') {
      $('#revGoalGroup').value = record.group; setOptions('Goal'); $('#revGoalProduct').value = record.product; $('#revGoalNet').value = record.net; $('#revGoalQty').value = record.qty; $('#revProductGoalForm').closest('details').open = true; $('#revProductGoalForm').scrollIntoView({behavior:'smooth'});
    } else {
      $('#revGoalManager').value = record.manager; $('#revManagerNet').value = record.net; $('#revManagerQty').value = record.qty; $('#revManagerGoalForm').closest('details').open = true; $('#revManagerGoalForm').scrollIntoView({behavior:'smooth'});
    }
  });
  $('#loginForm').addEventListener('submit', render);
  $('#productForm').addEventListener('submit', render);
  $('#productRows').addEventListener('click', render);
  window.addEventListener('portal-bulk-deleted',event=>{
    if (event.detail.key!==key) return;
    if (event.detail.ids.includes($('#revDailyId').value)) dailyReset();
    if (event.detail.settings) settings();
    render();
  });
})();
