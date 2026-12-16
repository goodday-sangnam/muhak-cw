const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const XLSX = require('../vendor/xlsx-0.20.3.min.js');

const source = fs.readFileSync(path.join(__dirname,'..','retail-outlets.js'),'utf8');
const functions = source.slice(source.indexOf('  const text ='), source.indexOf('  function read()'));
const {parseWorkbook,mergeImport} = vm.runInNewContext(`(() => {${functions}; return {parseWorkbook,mergeImport};})()`, {
  XLSX, crypto:{randomUUID:(()=>{let id=0;return ()=>`new-${++id}`})()}
});
const workbook = rows => ({SheetNames:['Sheet1'],Sheets:{Sheet1:XLSX.utils.aoa_to_sheet(rows)}});
const header = ['구분','담당자','매장명','상권','체인','비고'];
const plain = value => JSON.parse(JSON.stringify(value));

test('엑셀 표의 완료·협의를 읽고 다른 상권의 같은 매장은 구별한다', () => {
  const parsed = parseWorkbook(workbook([['제목'],header,
    [1,'담당자','매장','상권1','체인',1],
    [2,'담당자','매장','상권2','', '협의']]));
  assert.deepEqual(plain(parsed),[
    {manager:'담당자',store:'매장',area:'상권1',chain:'체인',status:'완료'},
    {manager:'담당자',store:'매장',area:'상권2',chain:'',status:'협의'}
  ]);
});

test('잘못된 상태, 누락 및 파일 내 중복은 저장 전에 거부한다', () => {
  assert.throws(()=>parseWorkbook(workbook([header,[1,'A','매장','상권','', '미정']])),/비고/);
  assert.throws(()=>parseWorkbook(workbook([header,[1,'A','매장','','', 1]])),/상권/);
  assert.throws(()=>parseWorkbook(workbook([header,[1,'A','매장','상권','',1],[2,'A','매장','상권','','협의']])),/중복/);
});

test('재업로드는 같은 매장의 상태만 갱신하고 다른 자료와 파일에 없는 매장은 보존한다', () => {
  const previous = [
    {id:'old-nh',recordType:'nhOutlet',dealer:'예전 자료'},
    {id:'a',recordType:'retailOutlet',manager:'A',store:'매장',area:'상권',chain:'',status:'협의',other:'보존'},
    {id:'b',recordType:'retailOutlet',manager:'B',store:'매장',area:'상권',chain:'',status:'완료'}
  ];
  const incoming = [
    {manager:'A',store:'매장',area:'상권',chain:'',status:'완료'},
    {manager:'C',store:'매장',area:'상권',chain:'',status:'협의'}
  ];
  const {next,added,updated} = mergeImport(previous,incoming);
  assert.equal(added,1);
  assert.equal(updated,1);
  assert.equal(next[1].status,'완료');
  assert.equal(next[1].other,'보존');
  assert.deepEqual(plain(next[0]),previous[0]);
  assert.deepEqual(plain(next[2]),previous[2]);
  assert.equal(next[3].manager,'C');
  assert.equal(previous[1].status,'협의');
  assert.throws(()=>mergeImport([...previous,{...previous[1],id:'duplicate'}],incoming),/중복/);
});

test('첨부 엑셀에서 74개 매장과 완료 65건을 읽는다',{skip:!process.env.RETAIL_WORKBOOK},() => {
  const parsed = parseWorkbook(XLSX.read(fs.readFileSync(process.env.RETAIL_WORKBOOK),{type:'buffer'}));
  assert.equal(parsed.length,74);
  assert.equal(parsed.filter(row=>row.status==='완료').length,65);
  assert.equal(parsed.filter(row=>row.status==='협의').length,9);
});
