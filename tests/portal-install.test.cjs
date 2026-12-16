const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname,'..','portal-install.js'),'utf8');

function setup({mobile=false,ios=false,standalone=false}={}) {
  const listeners = {}, buttons = Array.from({length:2},()=>({
    hidden:true,handlers:{},addEventListener(type,handler){this.handlers[type]=handler}
  }));
  const guide = {textContent:'',open:false,showModal(){this.open=true},close(){this.open=false},setAttribute(){this.open=true}};
  const close = {addEventListener(type,handler){this.handler=handler}};
  const context = {
    document:{
      querySelectorAll:()=>buttons,
      querySelector:selector=>selector==='#installGuide'?guide:selector==='#installGuideText'?guide:close
    },
    window:{addEventListener(type,handler){listeners[type]=handler}},
    navigator:{userAgent:ios?'iPhone':mobile?'Android':'Desktop',platform:'',maxTouchPoints:0,standalone},
    matchMedia:query=>({matches:query.includes('max-width')?mobile:standalone}),
    console:{warn(){}}
  };
  vm.runInNewContext(source,context);
  return {buttons,guide,close,listeners};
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
