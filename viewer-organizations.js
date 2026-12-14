(() => {
  'use strict';
  const key='moa-organizations-v1', $=selector=>document.querySelector(selector);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const isViewer=()=>sessionStorage.getItem('moa-role')==='viewer';
  function read(){const rows=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(rows))throw new Error('기업체·사회단체 자료 형식이 올바르지 않습니다.');return rows}
  function render(){
    if(!isViewer())return;
    $('#organizationFormPanel').hidden=false;
    document.querySelector('#page-organizations th.admin-column').hidden=false;
    const rows=read();
    $('#organizationRows').innerHTML=rows.length?rows.map(row=>`<tr><td>${esc(row.category)}</td><td>${esc(row.name)}</td><td>${esc(row.contact||'')}</td><td>${esc(row.manager||'')}</td><td>${esc(row.active)}</td><td>${esc(row.area||'')}</td><td class="admin-column"><button class="btn" type="button" data-viewer-edit-organization="${esc(row.id)}">수정</button></td></tr>`).join(''):'<tr><td class="empty" colspan="7">등록된 기업체·사회단체가 없습니다.</td></tr>';
  }
  $('#organizationForm').addEventListener('submit',async event=>{
    if(!isViewer())return;
    event.preventDefault();
    const name=$('#organizationName').value.trim(),editing=$('#organizationRecordId').value,rows=read(),existing=editing&&rows.find(row=>row.id===editing);
    if(!name){$('#organizationStatus').textContent='명칭을 입력해 주세요.';return}
    if(editing&&!existing){$('#organizationStatus').textContent='수정할 자료가 없습니다. 새로고침해 주세요.';return}
    const record={...(existing||{}),id:existing?.id||Date.now().toString(36)+Math.random().toString(36).slice(2,7),category:$('#organizationCategory').value,name,contact:$('#organizationContact').value.trim(),manager:$('#organizationManager').value.trim(),active:$('#organizationActive').value,area:$('#organizationArea').value.trim()};
    const button=$('#organizationForm button[type="submit"]');button.disabled=true;
    try{
      if(window.parent===window||typeof window.parent.portalSaveViewerRecord!=='function')throw new Error('공유 포털에 다시 로그인해 주세요.');
      await window.parent.portalSaveViewerRecord(key,record,Boolean(existing));
      const latest=read(),index=latest.findIndex(row=>row.id===record.id);
      if(index<0)latest.push(record);else latest[index]=record;
      localStorage.setItem(key,JSON.stringify(latest));
      $('#organizationForm').reset();$('#organizationRecordId').value='';$('#organizationFormTitle').textContent='정보 등록';$('#organizationStatus').textContent='저장했습니다.';render();
    }catch(error){$('#organizationStatus').textContent='저장 실패: '+error.message}
    finally{button.disabled=false}
  });
  $('#organizationRows').addEventListener('click',event=>{
    if(!isViewer())return;
    const button=event.target.closest('[data-viewer-edit-organization]');if(!button)return;
    const row=read().find(item=>item.id===button.dataset.viewerEditOrganization);
    if(!row){$('#organizationStatus').textContent='해당 자료가 없습니다. 새로고침해 주세요.';return}
    for(const [id,field] of [['organizationRecordId','id'],['organizationCategory','category'],['organizationName','name'],['organizationContact','contact'],['organizationManager','manager'],['organizationActive','active'],['organizationArea','area']])$('#'+id).value=row[field]||'';
    $('#organizationFormTitle').textContent='정보 수정';$('#organizationStatus').textContent='수정 후 저장을 누르세요.';$('#organizationFormPanel').scrollIntoView({behavior:'smooth'});
  });
  $('#loginForm').addEventListener('submit',render);
  render();
})();
