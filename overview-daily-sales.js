(() => {
  'use strict';
  const KEY = 'moa-product-sales-v1';
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = value => Number(value).toLocaleString('ko-KR',{maximumFractionDigits:2});
  const validQuantity = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
  const today = () => {
    const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const get = type => parts.find(part=>part.type===type).value;
    return `${get('year')}-${get('month')}-${get('day')}`;
  };
  function previousDay(date) {
    const value = new Date(`${date}T00:00:00Z`);
    value.setUTCDate(value.getUTCDate()-1);
    return value.toISOString().slice(0,10);
  }
  function buildDailyIndex(rows) {
    const result = new Map(), reports = new Map(), manual = new Map();
    for (const row of rows) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(row.date || ''))) continue;
      if (row.recordType === 'revenueWorkbook') {
        if (reports.has(row.date)) throw new Error(`${row.date} 매출 엑셀 보고서가 중복되어 있습니다.`);
        reports.set(row.date,row);
      } else if (row.recordType === 'revenueDaily') {
        if (!manual.has(row.date)) manual.set(row.date,[]);
        manual.get(row.date).push(row);
      }
    }
    for (const date of new Set([...reports.keys(),...manual.keys()])) {
      const quantities = new Map(), report = reports.get(date);
      if (report) {
        if (!Array.isArray(report.managers)) throw new Error(`${date} 엑셀의 담당자 자료를 확인해 주세요.`);
        for (const manager of report.managers) {
          const name = String(manager.name || '').trim();
          if (!name) continue;
          if (quantities.has(name)) throw new Error(`${date} 엑셀의 담당자 '${name}'이 중복되어 있습니다.`);
          quantities.set(name,validQuantity(manager.qtyDaily) ? manager.qtyDaily : null);
        }
      } else {
        for (const row of manual.get(date)) {
          const name = String(row.manager || '').trim();
          if (!name) continue;
          const previous = quantities.has(name) ? quantities.get(name) : 0;
          quantities.set(name,previous === null || !validQuantity(row.qty) ? null : previous + row.qty);
        }
      }
      result.set(date,{source:report?'엑셀':'직접 입력',quantities});
    }
    return result;
  }
  function compareDays(index,date) {
    const current = index.get(date)?.quantities || new Map();
    const previous = index.get(previousDay(date))?.quantities || new Map();
    const names = [...new Set([...current.keys(),...previous.keys()])].sort((a,b)=>a.localeCompare(b,'ko'));
    return names.map(name=>{
      const now = current.has(name) ? current.get(name) : null;
      const before = previous.has(name) ? previous.get(name) : null;
      const difference = now == null || before == null ? null : now-before;
      return {name,now,before,difference,percent:difference == null || before === 0 ? null : difference/before*100};
    });
  }
  function dailyValue(index,date,manager) {
    const quantities = index.get(date)?.quantities;
    if (!quantities || !quantities.size) return null;
    if (manager) return quantities.has(manager) ? quantities.get(manager) : null;
    const values = [...quantities.values()];
    return values.some(value=>value == null) ? null : values.reduce((sum,value)=>sum+value,0);
  }
  const style = document.createElement('style');
  style.textContent = `
    .daily-overview .daily-overview-head{display:flex;align-items:end;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .daily-overview .daily-overview-head h2{margin:0 0 6px}
    .daily-overview label{font-size:13px;font-weight:700;color:#58617d}
    .daily-overview input,.daily-overview select{display:block;margin-top:5px;max-width:100%}
    .daily-overview .daily-chart{overflow-x:auto;padding:12px 0}
    .daily-overview .daily-chart svg{display:block;width:100%;min-width:620px;height:220px}
    .daily-overview .daily-note{font-size:12px;color:#68718c;line-height:1.55;margin:8px 0}
    .daily-overview .increase{color:#087d62;font-weight:700}.daily-overview .decrease{color:#b43d48;font-weight:700}
    .daily-overview .tablewrap{max-height:60vh}
    @media(max-width:720px){.daily-overview .daily-overview-head{align-items:stretch}.daily-overview .daily-overview-head label{flex:1;min-width:125px}}
  `;
  document.head.append(style);
  const overview = $('#page-overview');
  overview.querySelector('.head').insertAdjacentHTML('afterend',`
    <section class="panel daily-overview" id="dailyOverview">
      <div class="daily-overview-head"><div><h2>담당자별 전일 대비 판매량</h2><div class="panel-sub">매출관리의 일일 판매량 (본)</div></div><label>기준일<input id="overviewDailyDate" type="date"></label></div>
      <p class="daily-note">바로 전날과 비교합니다. 같은 날 엑셀 보고서가 있으면 엑셀만 사용하고, 없으면 직접 입력 자료를 사용합니다. 미등록·미확인은 ‘-’로 표시합니다.</p>
      <p class="daily-note" id="overviewDailySource" role="status"></p>
      <div class="tablewrap"><table><thead><tr><th>담당자</th><th class="num">전일 판매량</th><th class="num">기준일 판매량</th><th class="num">증감량</th><th class="num">전일 대비 증감률</th></tr></thead><tbody id="overviewDailyRows"></tbody></table></div>
      <div class="daily-overview-head" style="margin-top:22px"><div><h2>일자별 판매량 추이</h2><div class="panel-sub">기준일이 속한 달 · 단위: 본</div></div><label>담당자<select id="overviewDailyManager"><option value="">전체 담당자</option></select></label></div>
      <p class="daily-note">자료가 없는 날은 막대를 그리지 않습니다. 전체는 해당 일자에 등록된 담당자의 합계이며, 미확인 수량이 있으면 표시하지 않습니다. 그래프는 가로로 스크롤할 수 있습니다.</p>
      <div class="daily-chart" id="overviewDailyChart"></div>
      <details><summary>일자별 판매량 숫자로 보기</summary><div class="tablewrap"><table><thead><tr><th>일자</th><th class="num">판매량 (본)</th><th>자료 출처</th></tr></thead><tbody id="overviewDailyTrendRows"></tbody></table></div></details>
      <p class="daily-note" id="overviewDailyStatus" role="status"></p>
    </section>`);
  const dateInput = $('#overviewDailyDate'), managerSelect = $('#overviewDailyManager');
  dateInput.value = today();
  function renderChart(index,date,manager) {
    const [year,month] = date.split('-').map(Number), days = new Date(Date.UTC(year,month,0)).getUTCDate();
    const values = Array.from({length:days},(_,i)=>{
      const day = `${date.slice(0,7)}-${String(i+1).padStart(2,'0')}`;
      return {day,value:dailyValue(index,day,manager)};
    });
    const defined = values.filter(item=>item.value != null), max = Math.max(0,...defined.map(item=>item.value)), scale = Math.max(1,max);
    if (!defined.length) return '<p class="empty">선택한 달에 표시할 판매량이 없습니다.</p>';
    const width = Math.max(620,days*30), baseline = 175, height = 140, step = (width-40)/days;
    const bars = values.map((item,i)=>{
      const x = 25+i*step, h = item.value == null ? 0 : item.value/scale*height;
      const title = `${item.day}: ${item.value == null ? '자료 없음' : fmt(item.value)+'본'}`;
      const bar = item.value == null ? '' : `<rect x="${x.toFixed(1)}" y="${(baseline-h).toFixed(1)}" width="${Math.max(3,step-6).toFixed(1)}" height="${Math.max(item.value===0?2:0,h).toFixed(1)}" rx="2" fill="#28785f"><title>${esc(title)}</title></rect>`;
      return `${bar}<text x="${(x+step/2-3).toFixed(1)}" y="195" text-anchor="middle" font-size="10" fill="#68718c">${i+1}</text>`;
    }).join('');
    return `<svg viewBox="0 0 ${width} 220" style="min-width:${width}px" role="img" aria-label="${esc(date.slice(0,7))} ${esc(manager||'전체 담당자')} 일자별 판매량 그래프"><line x1="20" y1="${baseline}" x2="${width-10}" y2="${baseline}" stroke="#cdd5d1"/><text x="20" y="20" font-size="11" fill="#68718c">최대 ${fmt(max)}본</text>${bars}</svg>`;
  }
  function render() {
    const status = $('#overviewDailyStatus');
    try {
      const date = dateInput.value;
      if (!date) throw new Error('기준일을 선택해 주세요.');
      const rows = JSON.parse(localStorage.getItem(KEY)||'[]');
      if (!Array.isArray(rows)) throw new Error('매출 자료 형식이 올바르지 않습니다.');
      const index = buildDailyIndex(rows), previous = previousDay(date), comparison = compareDays(index,date);
      $('#overviewDailySource').textContent = `기준일 ${date}: ${index.get(date)?.source || '자료 없음'} · 전일 ${previous}: ${index.get(previous)?.source || '자료 없음'} · 전일 판매량이 0이면 증감률은 표시하지 않습니다.`;
      const quantity = value => value == null ? '-' : fmt(value);
      $('#overviewDailyRows').innerHTML = comparison.length ? comparison.map(item=>{
        const sign = item.difference > 0 ? '+' : '';
        const cls = item.difference > 0 ? 'increase' : item.difference < 0 ? 'decrease' : '';
        return `<tr><td>${esc(item.name)}</td><td class="num">${quantity(item.before)}</td><td class="num">${quantity(item.now)}</td><td class="num ${cls}">${item.difference == null?'-':sign+fmt(item.difference)}</td><td class="num ${cls}">${item.percent == null?'-':sign+item.percent.toFixed(1)+'%'}</td></tr>`;
      }).join('') : '<tr><td colspan="5" class="empty">기준일과 전일에 등록된 담당자 자료가 없습니다.</td></tr>';
      const selected = managerSelect.value, names = new Set();
      for (const [day,data] of index) if (day.startsWith(date.slice(0,7)+'-')) for (const name of data.quantities.keys()) names.add(name);
      managerSelect.innerHTML = '<option value="">전체 담당자</option>'+[...names].sort((a,b)=>a.localeCompare(b,'ko')).map(name=>`<option value="${esc(name)}">${esc(name)}</option>`).join('');
      managerSelect.value = names.has(selected) ? selected : '';
      $('#overviewDailyChart').innerHTML = renderChart(index,date,managerSelect.value);
      const [year,month] = date.split('-').map(Number), days = new Date(Date.UTC(year,month,0)).getUTCDate();
      $('#overviewDailyTrendRows').innerHTML = Array.from({length:days},(_,i)=>{
        const day = `${date.slice(0,7)}-${String(i+1).padStart(2,'0')}`;
        const value = dailyValue(index,day,managerSelect.value);
        return `<tr><td>${day}</td><td class="num">${value == null ? '-' : fmt(value)}</td><td>${esc(index.get(day)?.source || '자료 없음')}</td></tr>`;
      }).join('');
      status.textContent = '';
    } catch (error) {
      $('#overviewDailyRows').innerHTML = '<tr><td colspan="5" class="empty">판매량을 표시할 수 없습니다.</td></tr>';
      $('#overviewDailySource').textContent = '';
      $('#overviewDailyChart').innerHTML = '';
      $('#overviewDailyTrendRows').innerHTML = '';
      status.textContent = '판매량 조회 실패: '+error.message;
    }
  }
  dateInput.addEventListener('change',render);
  managerSelect.addEventListener('change',render);
  window.addEventListener('revenue-data-changed',render);
  window.addEventListener('portal-bulk-deleted',event=>{if(event.detail.key===KEY)render()});
  render();
})();
