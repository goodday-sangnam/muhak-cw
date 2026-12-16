(() => {
  'use strict';
  const performance = 'moa-performance-v1';
  const annual = 'moa-annual-sales-v1';
  const revenue = 'moa-product-sales-v1';
  const configs = [
    {id:'organizationRows',key:'moa-organizations-v1',selector:'[data-del-o]',attribute:'delO'},
    {id:'salesGoalRows',key:performance,goal:true},
    {id:'promotionGoalRows',key:performance,goal:true},
    {id:'salesPerformanceRows',key:performance,selector:'[data-delete-sales]',attribute:'deleteSales'},
    {id:'salesReturnRows',key:performance,selector:'[data-sales-return-delete]',attribute:'salesReturnDelete'},
    {id:'promotionPerformanceRows',key:performance,selector:'[data-delete-promo]',attribute:'deletePromo'},
    {id:'nhOutletRows',key:performance,selector:'[data-delete-nh]',attribute:'deleteNh'},
    {id:'pdTableRows',key:annual,selector:'[data-pd-action="deleteAccount"]',attribute:'id',accounts:true,label:'거래처'},
    {id:'pdTableRows',key:annual,selector:'[data-pd-action="deleteGoal"]',attribute:'id',label:'월 목표'},
    {id:'pdDailyRows',key:annual,selector:'[data-pd-action="deleteDaily"]',attribute:'id'},
    {id:'secondaryRows',key:annual,selector:'[data-secondary-delete]',attribute:'secondaryDelete'},
    {id:'revWorkRows',key:revenue,selector:'[data-bulk-setting="month"]',attribute:'id',label:'월 영업일수',checkLabel:'월 영업일수',settings:true},
    {id:'revWorkRows',key:revenue,selector:'[data-bulk-setting="day"]',attribute:'id',label:'기준일 영업 현황',checkLabel:'기준일 영업 현황',settings:true},
    {id:'revProductRows',key:revenue,selector:'[data-rev-delete="productGoal"]',attribute:'id'},
    {id:'revManagerRows',key:revenue,selector:'[data-rev-delete="managerGoal"]',attribute:'id'},
    {id:'revDailyRows',key:revenue,selector:'[data-rev-delete="daily"]',attribute:'id'},
    {id:'revenueWorkbookReports',key:revenue,reports:true},
    {id:'dealerWorkbookReports',key:annual,reports:true},
    {id:'revenueManagementReports',key:revenue,reports:true},
    {id:'dealerManagementReports',key:annual,reports:true}
  ];
  const isAdmin = () => sessionStorage.getItem('moa-role') === 'admin';
  for (const config of configs) {
    const container = document.getElementById(config.id);
    if (!container) continue;
    const toolbar = document.createElement('div');
    toolbar.className = config.reports ? 'bulk-toolbar bulk-toolbar--report' : 'bulk-toolbar';
    const labelText = config.label || '항목';
    const group = config.id + (config.label || '');
    toolbar.innerHTML = `${config.label ? `<span class="bulk-toolbar-title">${labelText}</span>` : ''}<label><input type="checkbox" data-bulk-all> 전체 선택</label><button class="btn delete" type="button" data-bulk-selected>선택 삭제</button><button class="btn delete" type="button" data-bulk-delete-all>모두 삭제</button><span class="status" role="status"></span>`;
    const anchor = config.reports ? container : container.closest('.tablewrap');
    anchor.before(toolbar);
    const selectAll = toolbar.querySelector('[data-bulk-all]');
    const status = toolbar.querySelector('[role="status"]');
    const allChecks = () => [...container.querySelectorAll('input[data-bulk-check]')].filter(input=>input.dataset.bulkGroup===group);
    const checks = () => allChecks().filter(input=>!input.closest(config.reports ? 'details' : 'tr')?.hidden);
    function decorate() {
      toolbar.hidden = !isAdmin();
      if (!isAdmin()) return;
      const entries = config.reports ? container.querySelectorAll('details[data-bulk-report]') : container.querySelectorAll('tr');
      for (const entry of entries) {
        const action = config.selector && entry.querySelector(config.selector);
        const id = config.reports ? entry.dataset.bulkReport : config.goal ? entry.dataset.bulkGoal : action?.dataset[config.attribute];
        const cell = config.reports ? entry.querySelector('summary') : entry.querySelector('td.admin-column');
        if (!id || !cell || [...cell.querySelectorAll('[data-bulk-check]')].some(input=>input.dataset.bulkGroup===group)) continue;
        const label = document.createElement('label');
        label.className = 'bulk-row-check';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.dataset.bulkCheck = id;
        input.dataset.bulkGroup = group;
        input.setAttribute('aria-label',`삭제할 ${labelText} 선택`);
        label.append(input);
        if (config.checkLabel) label.append(` ${config.checkLabel}`);
        if (config.reports) label.addEventListener('click',event=>event.stopPropagation());
        else cell.classList.add('bulk-action-cell');
        if (action) action.before(label); else cell.prepend(label);
      }
      selectAll.checked = false;
      selectAll.indeterminate = false;
    }
    new MutationObserver(decorate).observe(container,{childList:true});
    decorate();
    document.getElementById('loginForm').addEventListener('submit',()=>setTimeout(decorate,0));
    selectAll.addEventListener('change',()=>checks().forEach(input=>{input.checked=selectAll.checked}));
    container.addEventListener('change',event=>{
      if (!event.target.matches('[data-bulk-check]')||event.target.dataset.bulkGroup!==group) return;
      for (const input of checks()) if (input.dataset.bulkCheck===event.target.dataset.bulkCheck) input.checked=event.target.checked;
      const all=checks(), selected=all.filter(input=>input.checked).length;
      selectAll.checked=all.length>0&&selected===all.length;
      selectAll.indeterminate=selected>0&&selected<all.length;
    });
    container.addEventListener('portal-filter-changed',()=>{
      const visible=new Set(checks());
      allChecks().forEach(input=>{if(!visible.has(input))input.checked=false});
      const selected=[...visible].filter(input=>input.checked).length;
      selectAll.checked=visible.size>0&&selected===visible.size;
      selectAll.indeterminate=selected>0&&selected<visible.size;
    });
    toolbar.addEventListener('click',async event=>{
      const button=event.target.closest('button');
      if (!button || !isAdmin()) return;
      const all=button.hasAttribute('data-bulk-delete-all');
      const ids=[...new Set(checks().filter(input=>all||input.checked).map(input=>input.dataset.bulkCheck))];
      if (!ids.length) { status.textContent=all?'표시된 삭제 가능 항목이 없습니다.':'삭제할 항목을 선택해 주세요.'; return; }
      const note=config.accounts?' 연결된 월 목표 또는 일일 실적이 있는 거래처는 삭제할 수 없습니다.':'';
      if (!confirm(`${all?'현재 목록에 표시된':'선택한'} ${ids.length}건을 삭제할까요?${note}`)) return;
      for (const control of toolbar.querySelectorAll('button,input')) control.disabled=true;
      status.textContent='삭제 중…';
      try {
        if (window.parent===window || typeof window.parent.portalDeleteRecords!=='function') throw new Error('공유 포털을 새로고침해 주세요.');
        await window.parent.portalDeleteRecords(config.key,ids,Boolean(config.accounts));
        window.dispatchEvent(new CustomEvent('portal-bulk-deleted',{detail:{key:config.key,ids,settings:Boolean(config.settings)}}));
        status.textContent=`${ids.length}건을 삭제했습니다.`;
      } catch(error) {
        status.textContent='삭제 실패: '+error.message;
      } finally {
        for (const control of toolbar.querySelectorAll('button,input')) control.disabled=false;
      }
    });
  }
})();
