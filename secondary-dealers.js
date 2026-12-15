(() => {
  'use strict';
  const key = 'moa-annual-sales-v1';
  const page = document.querySelector('#secondaryDealerPage');
  const $ = selector => page.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const isAdmin = () => sessionStorage.getItem('moa-role') === 'admin';
  const canEdit = () => ['admin','viewer'].includes(sessionStorage.getItem('moa-role'));
  const read = () => {
    const rows = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(rows)) throw new Error('거래처 자료 형식이 올바르지 않습니다.');
    return rows;
  };
  const write = rows => {
    localStorage.setItem(key,JSON.stringify(rows));
    window.dispatchEvent(new Event('dealer-data-changed'));
  };
  page.insertAdjacentHTML('beforeend',`
    <section id="secondaryFormPanel" class="panel" hidden>
      <div class="section-head"><div><h2 id="secondaryFormTitle">차상위 판매처 등록</h2><div class="panel-sub">판매비율은 당사품 판매량 ÷ 전체 판매량으로 자동 계산됩니다.</div></div></div>
      <form id="secondaryForm">
        <input id="secondaryId" type="hidden">
        <div class="form-grid">
          <label>이름<input id="secondaryName" required></label>
          <label>상권<input id="secondaryArea" required></label>
          <label>업소명<input id="secondaryShop" required></label>
          <label>전체 판매량<input id="secondaryTotal" type="number" min="0" step="1" required></label>
          <label>당사품 판매량<input id="secondaryOwn" type="number" min="0" step="1" required></label>
        </div>
        <div class="actions"><button id="secondaryReset" class="btn" type="button">입력 초기화</button><button class="btn primary" type="submit">저장</button></div>
        <div id="secondaryStatus" class="status" role="status"></div>
      </form>
    </section>
    <section class="panel tablepanel"><div class="tablehead"><h2>차상위 판매처 목록</h2></div>
      <div class="tablewrap"><table><thead><tr><th>이름</th><th>상권</th><th>업소명</th><th class="num">전체 판매량</th><th class="num">당사품 판매량</th><th class="num">판매비율</th><th class="admin-column">작업</th></tr></thead><tbody id="secondaryRows"></tbody></table></div>
    </section>
  `);
  function reset() {
    $('#secondaryForm').reset();
    $('#secondaryId').value = '';
    $('#secondaryFormTitle').textContent = '차상위 판매처 등록';
    $('#secondaryStatus').textContent = '';
  }
  function render() {
    const admin = isAdmin(), editable = canEdit();
    $('#secondaryFormPanel').hidden = !editable;
    page.querySelectorAll('th.admin-column').forEach(cell => { cell.hidden = !editable; });
    const rows = read().filter(row => row.recordType === 'secondaryDealer').sort((a,b) => a.area.localeCompare(b.area,'ko') || a.shop.localeCompare(b.shop,'ko'));
    $('#secondaryRows').innerHTML = rows.length ? rows.map(row => {
      const ratio = row.total > 0 ? (row.own / row.total * 100).toFixed(1)+'%' : '-';
      return `<tr><td>${esc(row.name)}</td><td>${esc(row.area)}</td><td>${esc(row.shop)}</td><td class="num">${Number(row.total).toLocaleString('ko-KR')}</td><td class="num">${Number(row.own).toLocaleString('ko-KR')}</td><td class="num">${ratio}</td><td class="admin-column" ${editable?'':'hidden'}><button type="button" class="btn" data-secondary-edit="${esc(row.id)}">수정</button>${admin?` <button type="button" class="btn delete" data-secondary-delete="${esc(row.id)}">삭제</button>`:''}</td></tr>`;
    }).join('') : '<tr><td class="empty" colspan="7">등록된 차상위 판매처가 없습니다.</td></tr>';
  }
  $('#secondaryForm').addEventListener('submit',async event => {
    event.preventDefault();
    if (!canEdit()) return;
    const name=$('#secondaryName').value.trim(),area=$('#secondaryArea').value.trim(),shop=$('#secondaryShop').value.trim(),total=Number($('#secondaryTotal').value),own=Number($('#secondaryOwn').value),editing=$('#secondaryId').value;
    if (!name || !area || !shop) { $('#secondaryStatus').textContent='이름, 상권과 업소명을 입력해 주세요.'; return; }
    if (own > total) { $('#secondaryStatus').textContent='당사품 판매량은 전체 판매량을 초과할 수 없습니다.'; return; }
    const rows=read(),existing=editing && rows.find(row=>row.recordType==='secondaryDealer'&&row.id===editing);
    if (editing && !existing) { $('#secondaryStatus').textContent='수정할 판매처가 없습니다. 새로고침해 주세요.'; return; }
    const record={...(existing||{}),id:existing?.id||Date.now().toString(36)+Math.random().toString(36).slice(2,9),recordType:'secondaryDealer',name,area,shop,total,own};
    if (!isAdmin()) {
      const button=$('#secondaryForm button[type="submit"]');button.disabled=true;
      try {
        if (window.parent===window||typeof window.parent.portalSaveViewerRecord!=='function') throw new Error('공유 포털에 다시 로그인해 주세요.');
        await window.parent.portalSaveViewerRecord(key,record,Boolean(existing));
        const latest=read(),index=latest.findIndex(row=>row.id===record.id);
        if(index<0)latest.push(record);else latest[index]=record;
        write(latest);
      } catch(error) { $('#secondaryStatus').textContent='저장 실패: '+error.message; return; }
      finally { button.disabled=false; }
    } else {
      if(existing)Object.assign(existing,record);else rows.push(record);
      write(rows);
    }
    reset(); $('#secondaryStatus').textContent='판매처를 저장했습니다.'; render();
  });
  $('#secondaryReset').addEventListener('click',reset);
  $('#secondaryRows').addEventListener('click',event => {
    if (!canEdit()) return;
    const edit=event.target.closest('[data-secondary-edit]'),remove=event.target.closest('[data-secondary-delete]');
    if (!edit && !remove) return;
    const rows=read(),id=edit ? edit.dataset.secondaryEdit : remove.dataset.secondaryDelete,row=rows.find(item=>item.recordType==='secondaryDealer'&&item.id===id);
    if (!row) { $('#secondaryStatus').textContent='해당 판매처를 찾을 수 없습니다. 새로고침해 주세요.'; return; }
    if (edit) {
      $('#secondaryId').value=row.id; $('#secondaryName').value=row.name; $('#secondaryArea').value=row.area; $('#secondaryShop').value=row.shop; $('#secondaryTotal').value=row.total; $('#secondaryOwn').value=row.own;
      $('#secondaryFormTitle').textContent='차상위 판매처 수정'; $('#secondaryStatus').textContent='수정 후 저장을 누르세요.'; $('#secondaryFormPanel').scrollIntoView({behavior:'smooth'});
    } else if (isAdmin() && confirm('이 차상위 판매처를 삭제할까요?')) {
      write(rows.filter(item=>item.id!==id)); if ($('#secondaryId').value===id) reset(); render();
    }
  });
  document.querySelector('#loginForm').addEventListener('submit',render);
  window.addEventListener('portal-bulk-deleted',event=>{
    if (event.detail.key!==key) return;
    if (event.detail.ids.includes($('#secondaryId').value)) reset();
    render();
  });
  render();
})();
