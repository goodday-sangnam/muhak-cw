const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname,'..','portal-install.js'),'utf8');

function setup({mobile=false,ios=false,standalone=false,kakao=false}={}) {
  const listeners = {}, buttons = Array.from({length:2},()=>({
    hidden:true,handlers:{},addEventListener(type,handler){this.handlers[type]=handler}
  }));
  const guide = {textContent:'',open:false,showModal(){this.open=true},close(){this.open=false},setAttribute(){this.open=true}};
  const close = {addEventListener(type,handler){this.handler=handler}};
  const notices = Array.from({length:3},()=>({hidden:true}));
  const links = Array.from({length:3},()=>({href:'#',textContent:''}));
  const context = {
    document:{
      querySelectorAll:selector=>selector==='.install-portal'?buttons:selector==='.kakao-external'?notices:links,
      querySelector:selector=>selector==='#installGuide'?guide:selector==='#installGuideText'?guide:close
    },
    window:{addEventListener(type,handler){listeners[type]=handler}},
    navigator:{userAgent:(ios?'iPhone':mobile?'Android':'Desktop')+(kakao?' KAKAOTALK':''),platform:'',maxTouchPoints:0,standalone},
    location:{protocol:'https:',origin:'https://example.com',host:'example.com',pathname:'/portal/shared-portal.html',search:'?sensitive=value',hash:'#private'},
    matchMedia:query=>({matches:query.includes('max-width')?mobile:standalone}),
    console:{warn(){}}
  };
  vm.runInNewContext(source,context);
  return {buttons,guide,close,listeners,notices,links};
}

test('모바일에서는 설치 프롬프트 이벤트가 없어도 안내 버튼이 보인다',async()=>{
  const result=setup({mobile:true,ios:true});
  assert.deepEqual(result.buttons.map(button=>button.hidden),[false,false]);
  await result.buttons[0].handlers.click();
  assert.equal(result.guide.open,true);
  assert.match(result.guide.textContent,/Safari.*공유.*홈 화면에 추가/);
});

test('지원되는 브라우저는 설치 프롬프트를 사용하고 설치 완료 후 버튼을 숨긴다',async()=>{
  const result=setup({mobile:false});
  assert.deepEqual(result.buttons.map(button=>button.hidden),[true,true]);
  let prompted=false;
  const prompt={preventDefault(){},async prompt(){prompted=true},userChoice:Promise.resolve({outcome:'accepted'})};
  result.listeners.beforeinstallprompt(prompt);
  assert.deepEqual(result.buttons.map(button=>button.hidden),[false,false]);
  await result.buttons[0].handlers.click();
  assert.equal(prompted,true);
  assert.deepEqual(result.buttons.map(button=>button.hidden),[true,true]);
});

test('이미 설치된 PWA에서는 설치 버튼을 표시하지 않는다',()=>{
  const result=setup({mobile:true,standalone:true});
  assert.deepEqual(result.buttons.map(button=>button.hidden),[true,true]);
});

test('카카오톡 안드로이드에서는 Chrome 열기 링크와 수동 대안을 안내한다',async()=>{
  const result=setup({mobile:true,kakao:true});
  assert.ok(result.notices.every(notice=>!notice.hidden));
  assert.match(result.links[0].href,/^intent:\/\/example\.com\/portal\/shared-portal\.html#Intent;scheme=https;package=com\.android\.chrome;/);
  assert.doesNotMatch(result.links[0].href,/sensitive|private/);
  assert.equal(result.links[0].textContent,'Chrome으로 열기');
  let prompted=false;
  result.listeners.beforeinstallprompt({preventDefault(){},async prompt(){prompted=true}});
  await result.buttons[0].handlers.click();
  assert.match(result.guide.textContent,/Chrome.*카카오톡 메뉴/);
  assert.equal(prompted,false);
});

test('카카오톡 아이폰에서는 외부 브라우저 열기와 홈 화면 추가를 안내한다',async()=>{
  const result=setup({mobile:true,ios:true,kakao:true});
  assert.equal(result.links[0].href,'kakaotalk://web/openExternal?url=https%3A%2F%2Fexample.com%2Fportal%2Fshared-portal.html');
  await result.buttons[0].handlers.click();
  assert.match(result.guide.textContent,/외부 브라우저.*홈 화면에 추가/);
  assert.ok(setup({mobile:true,ios:true}).notices.every(notice=>notice.hidden));
});
