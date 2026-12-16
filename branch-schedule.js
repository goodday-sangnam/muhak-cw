(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const role = () => ['admin','viewer'].includes(sessionStorage.getItem('moa-role'));
  const today = () => {
    const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const get = type => parts.find(part=>part.type===type).value;
    return `${get('year')}-${get('month')}-${get('day')}`;
  };
  function monthCells(month) {
    const [year,value] = month.split('-').map(Number), start = new Date(Date.UTC(year,value-1,1)).getUTCDay();
    const days = new Date(Date.UTC(year,value,0)).getUTCDate();
    return [...Array(start).fill(null),...Array.from({length:days},(_,i)=>`${month}-${String(i+1).padStart(2,'0')}`)];
  }
  function changeMonth(month,offset) {
    const [year,value] = month.split('-').map(Number), date = new Date(Date.UTC(year,value-1+offset,1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth()+1).padStart(2,'0')}`;
  }
  const style = document.createElement('style');
  style.textContent = `
    .schedule-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .schedule-month{display:flex;align-items:center;gap:10px;font-weight:700}
    .schedule-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin-top:14px}
    .schedule-weekday{text-align:center;font-size:12px;color:#68718c;padding:5px 0}
    .schedule-day{min-width:0;min-height:84px;text-align:left;vertical-align:top;padding:6px;border:1px solid #e4e6f0;border-radius:8px;background:#fff;color:#1d2340}
    .schedule-day[aria-pressed=true]{border:2px solid #173b80;background:#edf2fa}
    .schedule-day strong{display:block;font-size:13px}.schedule-day span{display:block;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:3px;color:#24654e}
    .schedule-empty{min-height:84px}.schedule-list{display:grid;gap:8px;margin-top:12px}
    .schedule-item{display:flex;gap:8px;align-items:flex-start;border:1px solid #e4e6f0;border-radius:9px;padding:10px}
    .schedule-item input,.schedule-toolbar input{width:auto;min-height:auto;margin:3px 0}
    .schedule-item-content{flex:1;min-width:0;overflow-wrap:anywhere}.schedule-item-content p{margin:5px 0 0;white-space:pre-wrap;color:#68718c;font-size:13px}
    .schedule-toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px}
    .schedule-toolbar label{display:flex;align-items:center;gap:5px;font-size:12px}
    .schedule-memo{width:100%;min-height:80px;padding:10px;border:1px solid #e4e6f0;border-radius:8px;font:inherit;resize:vertical}
    @media(max-width:720px){.schedule-day,.schedule-empty{min-height:60px}.schedule-day{padding:4px}.schedule-day span{font-size:10px}.schedule-item{flex-wrap:wrap}.schedule-item-content{flex:1 1 70%}}
  `;
  document.head.append(style);
  $('.sidebar').insertAdjacentHTML('beforeend','<a class="nav-link" data-page="schedule" href="#schedule">▦ 지점 스케줄</a>');
  $('#appGrid').insertAdjacentHTML('beforeend','<button class="app-card" type="button" data-open="schedule" data-search="지점 스케줄 일정 달력 캘린더"><span class="app-icon">📅</span><span>지점 스케줄</span></button>');
  $('#mainContent').insertAdjacentHTML('beforeend',`
    <section id="page-schedule" class="page">
      <div class="head"><div><h1>지점 스케줄</h1><p class="sub">모든 사용자가 공유하는 지점 일정입니다.</p></div></div>
      <section class="panel"><div class="schedule-head"><div class="schedule-month"><button class="btn" type="button" id="schedulePrev" aria-label="이전 달">‹</button><span id="scheduleMonthLabel"></span><button class="btn" type="button" id="scheduleNext" aria-label="다음 달">›</button></div><button class="btn" type="button" id="scheduleToday">오늘</button></div>
        <div class="schedule-grid" id="scheduleGrid"></div>
      </section>
      <section class="panel"><div class="section-head"><div><h2 id="scheduleFormTitle">일정 등록</h2><div class="panel-sub">선택한 날짜에 일정을 등록하거나 수정할 수 있습니다.</div></div></div>
        <form id="scheduleForm"><input type="hidden" id="scheduleId"><div class="form-grid"><label>날짜<input id="scheduleDate" type="date" required></label><label>일정 제목<input id="scheduleTitle" maxlength="100" required></label></div><label>메모<textarea id="scheduleMemo" class="schedule-memo" maxlength="2000"></textarea></label><div class="actions"><button type="button" class="btn" id="scheduleReset">입력 초기화</button><button type="submit" class="btn primary" id="scheduleSave">저장</button></div></form><div class="status" id="scheduleStatus" role="status"></div>
      </section>
      <section class="panel"><h2 id="scheduleListTitle">선택한 날짜의 일정</h2><div class="schedule-toolbar"><label><input id="scheduleSelectAll" type="checkbox"> 전체 선택</label><button class="btn delete" id="scheduleDeleteSelected" type="button">선택 삭제</button><button class="btn delete" id="scheduleDeleteAll" type="button">이 날짜 모두 삭제</button></div><div class="schedule-list" id="scheduleList"></div></section>
    </section>`);
  let selected = today(), month = selected.slice(0,7), records = [], loadVersion = 0, busy = false;
  const status = $('#scheduleStatus');
  function reset() {
    $('#scheduleForm').reset();
    $('#scheduleId').value = '';
    $('#scheduleDate').value = selected;
    $('#scheduleFormTitle').textContent = '일정 등록';
  }
  function render() {
    $('#scheduleMonthLabel').textContent = `${month.slice(0,4)}년 ${Number(month.slice(5))}월`;
    const groups = new Map();
    for (const row of records) {
      if (!groups.has(row.date)) groups.set(row.date,[]);
      groups.get(row.date).push(row);
    }
    $('#scheduleGrid').innerHTML = ['일','월','화','수','목','금','토'].map(day=>`<div class="schedule-weekday">${day}</div>`).join('')+
      monthCells(month).map(date=>date?`<button class="schedule-day" type="button" data-schedule-date="${date}" aria-label="${date} 일정 ${(groups.get(date)||[]).length}건" aria-pressed="${date===selected}"><strong>${Number(date.slice(8))}</strong>${(groups.get(date)||[]).slice(0,2).map(row=>`<span>${esc(row.title)}</span>`).join('')}${(groups.get(date)||[]).length>2?`<span>+${groups.get(date).length-2}건</span>`:''}</button>`:'<div class="schedule-empty"></div>').join('');
    const list = (groups.get(selected)||[]).slice().sort((a,b)=>a.title.localeCompare(b.title,'ko'));
    $('#scheduleListTitle').textContent = `${selected} 일정 (${list.length}건)`;
    $('#scheduleSelectAll').checked = false;
    $('#scheduleList').innerHTML = list.length ? list.map(row=>`<div class="schedule-item"><input type="checkbox" data-schedule-check="${esc(row.id)}" aria-label="${esc(row.title)} 선택"><div class="schedule-item-content"><strong>${esc(row.title)}</strong>${row.memo?`<p>${esc(row.memo)}</p>`:''}</div><button class="btn" type="button" data-schedule-edit="${esc(row.id)}">수정</button><button class="btn delete" type="button" data-schedule-delete="${esc(row.id)}">삭제</button></div>`).join('') : '<p class="empty">등록된 일정이 없습니다.</p>';
  }
  async function load() {
    const version = ++loadVersion;
    try {
      if (window.parent === window || typeof window.parent.portalScheduleList !== 'function') throw new Error('공유 포털에 다시 로그인해 주세요.');
      const rows = await window.parent.portalScheduleList();
      if (version !== loadVersion) return false;
      if (!Array.isArray(rows)) throw new Error('일정 자료 형식이 올바르지 않습니다.');
      if (JSON.stringify(records)!==JSON.stringify(rows)) {
        records = rows;
        render();
      }
      return true;
    } catch (error) {
      if (version === loadVersion) status.textContent = '일정 조회 실패: '+error.message;
      return false;
    }
  }
  function selectDate(date) {
    selected = date; month = date.slice(0,7); reset(); render();
  }
  function open() {
    if (!role()) return;
    document.querySelectorAll('.page').forEach(page=>page.classList.toggle('active',page.id==='page-schedule'));
    document.querySelectorAll('.nav-link').forEach(link=>link.classList.toggle('active',link.dataset.page==='schedule'));
    $('#crumbTitle').textContent = '지점 스케줄';
    if (matchMedia('(max-width:720px)').matches) {
      document.body.classList.add('mobile-mode');
      $('#mobileHome').hidden = true; $('#mainContent').hidden = false;
    } else if (location.protocol !== 'about:') history.replaceState(null,'','#schedule');
    window.scrollTo(0,0);
    load();
  }
  $('.nav-link[data-page="schedule"]').addEventListener('click',event=>{event.preventDefault();open()});
  $('[data-open="schedule"]').addEventListener('click',event=>{event.stopPropagation();open()});
  window.addEventListener('portal-mobile-restore',event=>{if(event.detail?.page==='schedule')load()});
  $('#schedulePrev').addEventListener('click',()=>selectDate(changeMonth(month,-1)+'-01'));
  $('#scheduleNext').addEventListener('click',()=>selectDate(changeMonth(month,1)+'-01'));
  $('#scheduleToday').addEventListener('click',()=>selectDate(today()));
  $('#scheduleGrid').addEventListener('click',event=>{
    const button=event.target.closest('[data-schedule-date]');
    if(button) selectDate(button.dataset.scheduleDate);
  });
  $('#scheduleDate').addEventListener('change',event=>{
    const date=event.target.value;
    if(date){selected=date;month=date.slice(0,7);render()}
  });
  $('#scheduleReset').addEventListener('click',reset);
  $('#scheduleForm').addEventListener('submit',async event=>{
    event.preventDefault();
    if (!role() || busy) return;
    const id=$('#scheduleId').value, date=$('#scheduleDate').value, title=$('#scheduleTitle').value.trim(), memo=$('#scheduleMemo').value.trim();
    if (!date || !title) { status.textContent='날짜와 일정 제목을 입력해 주세요.'; return; }
    try {
      if (window.parent === window || typeof window.parent.portalScheduleSave !== 'function') throw new Error('공유 포털에 다시 로그인해 주세요.');
      busy=true; $('#scheduleSave').disabled=true; status.textContent='저장 중…';
      await window.parent.portalScheduleSave({id:id||`branch-schedule:${crypto.randomUUID()}`,recordType:'branchSchedule',date,title,memo},Boolean(id));
      selected=date;month=date.slice(0,7);reset();if(await load())status.textContent='일정을 저장했습니다.';
    } catch(error) { status.textContent='일정 저장 실패: '+error.message; }
    finally { busy=false; $('#scheduleSave').disabled=false; }
  });
  async function remove(ids) {
    if (!role() || busy || !ids.length) { if(!ids.length)status.textContent='삭제할 일정을 선택해 주세요.'; return; }
    if (!confirm(`${selected} 일정 ${ids.length}건을 삭제할까요?`)) return;
    let completed=0;
    try {
      if(window.parent===window||typeof window.parent.portalScheduleDelete!=='function')throw new Error('공유 포털에 다시 로그인해 주세요.');
      busy=true; status.textContent='삭제 중…';
      for (const id of ids) { await window.parent.portalScheduleDelete(id); completed++; }
      if(ids.includes($('#scheduleId').value))reset();
      if(await load())status.textContent=`${completed}건을 삭제했습니다.`;
    } catch(error) {
      await load();status.textContent=`${completed}건 삭제 후 중단: ${error.message}`;
    } finally { busy=false; }
  }
  $('#scheduleSelectAll').addEventListener('change',event=>$('#scheduleList').querySelectorAll('[data-schedule-check]').forEach(input=>{input.checked=event.target.checked}));
  $('#scheduleDeleteSelected').addEventListener('click',()=>remove([...$('#scheduleList').querySelectorAll('[data-schedule-check]:checked')].map(input=>input.dataset.scheduleCheck)));
  $('#scheduleDeleteAll').addEventListener('click',()=>remove(records.filter(row=>row.date===selected).map(row=>row.id)));
  $('#scheduleList').addEventListener('click',event=>{
    const edit=event.target.closest('[data-schedule-edit]'),del=event.target.closest('[data-schedule-delete]');
    if(del){remove([del.dataset.scheduleDelete]);return}
    if(edit){
      const row=records.find(item=>item.id===edit.dataset.scheduleEdit);
      if(!row){status.textContent='일정을 찾을 수 없습니다. 다시 불러와 주세요.';return}
      $('#scheduleId').value=row.id;$('#scheduleDate').value=row.date;$('#scheduleTitle').value=row.title;$('#scheduleMemo').value=row.memo||'';
      $('#scheduleFormTitle').textContent='일정 수정';status.textContent='수정 후 저장해 주세요.';
      $('#scheduleForm').scrollIntoView({behavior:'smooth'});
    }
  });
  window.addEventListener('portal-schedule-changed',()=>{if($('#page-schedule').classList.contains('active'))load()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&$('#page-schedule').classList.contains('active'))load()});
  setInterval(()=>{if(!document.hidden&&$('#page-schedule').classList.contains('active'))load()},30000);
  reset();render();
})();
