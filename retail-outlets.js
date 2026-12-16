(() => {
  'use strict';
  const KEY = 'moa-performance-v1';
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const admin = () => sessionStorage.getItem('moa-role') === 'admin';
  const text = value => String(value ?? '').trim();
  const identity = row => JSON.stringify([row.manager, row.store, row.area, row.chain].map(value => text(value).toLocaleLowerCase('ko-KR')));

  function parseWorkbook(workbook) {
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) throw new Error('엑셀 시트를 찾지 못했습니다.');
    if (sheet['!fullref']) throw new Error('엑셀 행이 너무 많습니다. 10,000행 미만의 파일로 나누어 올려 주세요.');
    const rows = XLSX.utils.sheet_to_json(sheet, {header:1, defval:null, raw:true});
    const labels = ['구분','담당자','매장명','상권','체인','비고'];
    const header = rows.findIndex(row => labels.every(label => row.some(cell => text(cell) === label)));
    if (header < 0) throw new Error('구분, 담당자, 매장명, 상권, 체인, 비고 열을 찾지 못했습니다.');
    const index = label => rows[header].findIndex(cell => text(cell) === label);
    const result = [], seen = new Set();
    for (const [offset, row] of rows.slice(header + 1).entries()) {
      if (labels.every(label => !text(row[index(label)]))) continue;
      const line = header + offset + 2;
      const item = {
        manager:text(row[index('담당자')]), store:text(row[index('매장명')]),
        area:text(row[index('상권')]), chain:text(row[index('체인')])
      };
      const status = text(row[index('비고')]);
      if (!item.manager || !item.store || !item.area) throw new Error(`${line}행의 담당자, 매장명, 상권을 확인해 주세요.`);
      if (status !== '1' && status !== '협의') throw new Error(`${line}행의 비고는 1 또는 협의여야 합니다.`);
      item.status = status === '1' ? '완료' : '협의';
      const key = identity(item);
      if (seen.has(key)) throw new Error(`${line}행은 파일 안에 같은 담당자·매장명·상권·체인이 중복됩니다.`);
      seen.add(key);
      result.push(item);
    }
    if (!result.length) throw new Error('등록할 매장 자료가 없습니다.');
    return result;
  }

  function mergeImport(existing, incoming) {
    const next = [...existing], lookup = new Map();
    for (const [index, row] of next.entries()) {
      if (row.recordType !== 'retailOutlet') continue;
      const key = identity(row);
      if (lookup.has(key)) throw new Error('기존 목록에 같은 매장이 중복되어 있습니다. 중복을 정리한 후 다시 올려 주세요.');
      lookup.set(key, index);
    }
    let added = 0, updated = 0;
    for (const item of incoming) {
      const index = lookup.get(identity(item));
      if (index === undefined) {
        lookup.set(identity(item), next.length);
        next.push({...item, id:crypto.randomUUID(), recordType:'retailOutlet'});
        added++;
      } else {
        next[index] = {...next[index], status:item.status};
        updated++;
      }
    }
    return {next, added, updated};
  }

  function read() {
    const rows = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(rows)) throw new Error('저장된 실적 자료 형식이 올바르지 않습니다.');
    return rows;
  }
  const rate = (completed, total) => total ? `${(completed / total * 100).toFixed(1)}%` : '-';
  function render() {
    const rows = read().filter(row => row.recordType === 'retailOutlet');
    const completed = rows.filter(row => row.status === '완료').length, people = new Map();
    $('#retailActionsHeader').hidden = !admin();
    $('#nhDamgeumRate').textContent = rate(completed, rows.length);
    $('#nhDamgeumNote').textContent = rows.length ? `완료 ${completed} / 전체 ${rows.length}곳` : '등록된 매장 없음';
    for (const row of rows) {
      const summary = people.get(row.manager) || {total:0, completed:0};
      summary.total++;
      if (row.status === '완료') summary.completed++;
      people.set(row.manager, summary);
    }
    $('#nhOutletGoalRows').innerHTML = people.size ? [...people].sort(([a],[b]) => a.localeCompare(b,'ko')).map(([name,s]) =>
      `<tr><td>${esc(name)}</td><td class="num">${s.total}</td><td class="num">${s.completed}</td><td class="num">${rate(s.completed,s.total)}</td></tr>`).join('') :
      '<tr><td class="empty" colspan="4">등록된 소매 판매처가 없습니다.</td></tr>';
    $('#nhOutletRows').innerHTML = rows.length ? rows.map((row,index) =>
      `<tr><td>${index+1}</td><td>${esc(row.manager)}</td><td>${esc(row.store)}</td><td>${esc(row.area)}</td><td>${esc(row.chain || '-')}</td><td>${row.status === '완료' ? '1 (완료)' : '협의'}</td><td class="admin-column" ${admin()?'':'hidden'}><button class="btn" type="button" data-edit-retail="${esc(row.id)}">수정</button> <button class="btn delete" type="button" data-delete-nh="${esc(row.id)}">삭제</button></td></tr>`).join('') :
      '<tr><td class="empty" colspan="7">등록된 소매 판매처가 없습니다.</td></tr>';
  }
  async function persist(previous, next) {
    if (!admin() || window.parent === window || typeof window.parent.persistPortalCollection !== 'function' || window.parent.portalPerformanceDiffVersion !== 1)
      throw new Error('관리자로 공유 포털에 다시 로그인해 주세요.');
    await window.parent.persistPortalCollection(KEY, JSON.stringify(next), JSON.stringify(previous));
    window.parent.localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('sales-return-data-changed'));
    render();
  }
  function reset() {
    $('#nhOutletForm').reset();
    $('#nhOutletRecordId').value = '';
    $('#nhOutletFormTitle').textContent = '소매 판매처 등록';
    $('#nhOutletStatus').textContent = '';
  }
  $('#resetNhOutlet').addEventListener('click', reset);
  $('#nhOutletForm').addEventListener('submit', async event => {
    event.preventDefault();
    if (!admin()) return;
    const status = $('#nhOutletStatus'), submit = event.submitter;
    try {
      const existing = read(), id = $('#nhOutletRecordId').value;
      const item = {manager:text($('#nhOutletName').value), store:text($('#nhOutletDealer').value),
        area:text($('#nhOutletArea').value), chain:text($('#nhOutletChain').value), status:$('#nhOutletDamgeum100').value};
      if (!item.manager || !item.store || !item.area || !['완료','협의'].includes(item.status)) throw new Error('담당자, 매장명, 상권, 비고를 확인해 주세요.');
      if (existing.some(row => row.recordType === 'retailOutlet' && row.id !== id && identity(row) === identity(item)))
        throw new Error('같은 담당자·매장명·상권·체인의 매장이 이미 등록되어 있습니다.');
      const index = existing.findIndex(row => row.recordType === 'retailOutlet' && row.id === id);
      if (id && index < 0) throw new Error('수정할 매장이 없습니다. 목록을 다시 확인해 주세요.');
      const next = [...existing], record = {...(index < 0 ? {} : existing[index]), ...item, id:id || crypto.randomUUID(), recordType:'retailOutlet'};
      if (index < 0) next.push(record); else next[index] = record;
      if (submit) submit.disabled = true;
      status.textContent = '클라우드에 저장 중…';
      await persist(existing,next);
      reset();
      status.textContent = '소매 판매처를 저장했습니다.';
    } catch (error) { status.textContent = '저장 실패: ' + error.message; }
    finally { if (submit) submit.disabled = false; }
  });
  $('#nhOutletRows').addEventListener('click', async event => {
    if (!admin()) return;
    const edit = event.target.closest('[data-edit-retail]'), del = event.target.closest('[data-delete-nh]');
    if (edit) {
      const row = read().find(item => item.recordType === 'retailOutlet' && item.id === edit.dataset.editRetail);
      if (!row) return;
      $('#nhOutletRecordId').value = row.id;
      $('#nhOutletName').value = row.manager;
      $('#nhOutletDealer').value = row.store;
      $('#nhOutletArea').value = row.area;
      $('#nhOutletChain').value = row.chain;
      $('#nhOutletDamgeum100').value = row.status;
      $('#nhOutletFormTitle').textContent = '소매 판매처 수정';
      $('#nhOutletFormPanel').scrollIntoView({behavior:'smooth'});
    } else if (del && confirm('이 소매 판매처를 삭제할까요?')) {
      try {
        del.disabled = true;
        const existing = read();
        await persist(existing, existing.filter(row => row.id !== del.dataset.deleteNh));
        if ($('#nhOutletRecordId').value === del.dataset.deleteNh) reset();
      } catch (error) { $('#nhOutletStatus').textContent = '삭제 실패: ' + error.message; }
      finally { del.disabled = false; }
    }
  });
  const file = $('#retailFile'), save = $('#retailImport'), preview = $('#retailPreview'), importStatus = $('#retailImportStatus');
  let draft = null, version = 0;
  file.addEventListener('change', async () => {
    const current = ++version, selected = file.files[0];
    draft = null; save.hidden = true; preview.innerHTML = ''; importStatus.textContent = '';
    if (!selected) return;
    try {
      if (!admin()) throw new Error('관리자만 등록할 수 있습니다.');
      if (!/\.xlsx$/i.test(selected.name) || selected.size > 25*1024*1024) throw new Error('25MB 이하의 .xlsx 파일을 선택해 주세요.');
      if (!window.XLSX) throw new Error('엑셀 처리 프로그램을 불러오지 못했습니다.');
      importStatus.textContent = '엑셀을 읽고 있습니다…';
      const bytes = await selected.arrayBuffer();
      if (current !== version) return;
      const items = parseWorkbook(XLSX.read(bytes,{type:'array',sheetRows:10000}));
      const result = mergeImport(read(),items);
      draft = items;
      preview.innerHTML = `<p class="panel-sub">신규 ${result.added}건, 기존 매장 상태 갱신 ${result.updated}건. 기존 자료 중 파일에 없는 매장은 유지됩니다.</p><div class="tablewrap"><table><thead><tr><th>담당자</th><th>매장명</th><th>상권</th><th>체인</th><th>비고</th></tr></thead><tbody>${items.map(row=>`<tr><td>${esc(row.manager)}</td><td>${esc(row.store)}</td><td>${esc(row.area)}</td><td>${esc(row.chain || '-')}</td><td>${row.status === '완료' ? '1 (완료)' : '협의'}</td></tr>`).join('')}</tbody></table></div>`;
      save.hidden = false;
      importStatus.textContent = `${items.length}개 매장을 읽었습니다.`;
    } catch (error) { if (current === version) importStatus.textContent = '읽기 실패: ' + error.message; }
  });
  save.addEventListener('click', async () => {
    if (!draft || !admin()) return;
    try {
      const existing = read(), result = mergeImport(existing,draft);
      if (!confirm(`신규 ${result.added}건 추가, 기존 ${result.updated}건의 상태를 갱신할까요?`)) return;
      save.disabled = true; file.disabled = true;
      importStatus.textContent = '클라우드에 저장 중…';
      await persist(existing,result.next);
      reset();
      importStatus.textContent = `신규 ${result.added}건 추가, 기존 ${result.updated}건을 갱신했습니다.`;
      draft = null; save.hidden = true; file.value = ''; preview.innerHTML = '';
    } catch (error) { importStatus.textContent = '저장 실패: ' + error.message; }
    finally { save.disabled = false; file.disabled = false; }
  });
  window.addEventListener('portal-bulk-deleted', event => {
    if (event.detail.key !== KEY) return;
    if (event.detail.ids.includes($('#nhOutletRecordId').value)) reset();
    render();
  });
  $('#loginForm').addEventListener('submit', () => setTimeout(render,0));
  render();
})();
