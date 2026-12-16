const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname,'..');
const app = fs.readFileSync(path.join(root,'branch-schedule.js'),'utf8');
const bridge = fs.readFileSync(path.join(root,'shared-portal.html'),'utf8');
const calendarSource = app.slice(app.indexOf('  function monthCells('),app.indexOf('  const style ='));
const calendar = vm.runInNewContext(`(()=>{${calendarSource};return {monthCells,changeMonth}})()`);
const line = prefix => bridge.split('\n').find(value=>value.startsWith(prefix));

test('달력은 윤년과 연도 경계를 올바르게 표시한다',()=>{
  assert.equal(calendar.monthCells('2024-02').filter(Boolean).length,29);
  assert.equal(calendar.monthCells('2025-02').filter(Boolean).length,28);
  assert.equal(calendar.monthCells('2024-02').indexOf('2024-02-01'),4);
  assert.equal(calendar.changeMonth('2025-01',-1),'2024-12');
  assert.equal(calendar.changeMonth('2025-12',1),'2026-01');
});

test('일정 저장은 유효하지 않은 날짜와 빈 제목을 거부하고 성공을 확인한다',async()=>{
  let inserted=0;
  const table={insert(){inserted++;return {select:async()=>({data:[{id:'ok'}]})}}};
  const window={portalSaveStatusPending(){},portalSaveStatus(){}};
  const context={window,activeRole:'viewer',client:{from:()=>table},stores:{'moa-performance-v1':'performance'},setSyncStatus(){}};
  vm.runInNewContext(line('function validScheduleDate')+'\n'+line('window.portalScheduleSave='),context);
  const record={id:'branch-schedule:abc',recordType:'branchSchedule',date:'2024-02-29',title:'일정',memo:''};
  await assert.rejects(window.portalScheduleSave({...record,date:'2023-02-29'},false),/날짜/);
  await assert.rejects(window.portalScheduleSave({...record,title:'   '},false),/제목/);
  assert.equal(inserted,0);
  await window.portalScheduleSave(record,false);
  assert.equal(inserted,1);
});

test('기존 실적 저장은 일정 추가 수정 삭제를 동기화하지 않는다',async()=>{
  const calls=[];
  const table={
    upsert(rows){calls.push(['upsert',rows]);return {select:async()=>({data:rows.map(row=>({id:row.id}))})}},
    delete(){return {in:async(_,ids)=>{calls.push(['delete',ids]);return {}}}},
    select(){return {in:async()=>({data:[]})}}
  };
  const window={};
  const context={window,activeRole:'admin',queues:{},pendingChanges:{},stores:{'moa-performance-v1':'performance'},client:{from:()=>table},persistPortalCollection(){}};
  vm.runInNewContext(line('window.persistPortalCollection=(key,value,oldValue)=>'),context);
  const previous=[{id:'branch-schedule:old',recordType:'branchSchedule',title:'old'}, {id:'p',recordType:'other',value:1}];
  const next=[{id:'branch-schedule:new',recordType:'branchSchedule',title:'new'}, {id:'p',recordType:'other',value:2}];
  await window.persistPortalCollection('moa-performance-v1',JSON.stringify(next),JSON.stringify(previous));
  assert.equal(calls.length,1);
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0])),['upsert',[{id:'p',data:next[1]}]]);
});

test('일정 수정과 삭제는 해당 ID 및 일정 유형으로 제한하고 미확인 쓰기를 실패 처리한다',async()=>{
  const filters=[];
  const query={
    update(){return this},delete(){return this},
    eq(key,value){filters.push([key,value]);return this},
    async select(){return {data:[]}}
  };
  const window={portalSaveStatusPending(){},portalSaveStatus(){throw Error('실패한 쓰기를 성공 처리함')}};
  const context={window,activeRole:'viewer',client:{from:()=>query},stores:{'moa-performance-v1':'performance'},setSyncStatus(){}};
  vm.runInNewContext([line('function validScheduleDate'),line('window.portalScheduleSave='),line('window.portalScheduleDelete=')].join('\n'),context);
  const record={id:'branch-schedule:abc',recordType:'branchSchedule',date:'2025-01-01',title:'일정',memo:''};
  await assert.rejects(window.portalScheduleSave(record,true),/없거나 권한/);
  assert.deepEqual(filters.splice(0),[['id',record.id],['data->>recordType','branchSchedule']]);
  await assert.rejects(window.portalScheduleDelete(record.id),/없거나 권한/);
  assert.deepEqual(filters.splice(0),[['id',record.id],['data->>recordType','branchSchedule']]);
  await assert.rejects(window.portalScheduleDelete('other-record'),/권한/);
});
