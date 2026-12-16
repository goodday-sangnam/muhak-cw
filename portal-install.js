'use strict';

const installButtons = [...document.querySelectorAll('.install-portal')];
const installGuide = document.querySelector('#installGuide');
const installGuideText = document.querySelector('#installGuideText');
const isKakao = /KAKAOTALK/i.test(navigator.userAgent);
const isAndroid = /Android/i.test(navigator.userAgent);
const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installPrompt = null;
let installationAccepted = false;
const isMobile = () => matchMedia('(max-width: 720px)').matches ||
  /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function updateButtons() {
  for (const button of installButtons) button.hidden = isInstalled() || installationAccepted || (!isMobile() && !installPrompt);
}
if (isKakao && (isAndroid || isIos) && /^https?:$/.test(location.protocol)) {
  const url = location.origin + location.pathname;
  const href = isAndroid
    ? `intent://${location.host}${location.pathname}#Intent;scheme=${location.protocol.slice(0,-1)};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`
    : `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
  document.querySelectorAll('.kakao-external').forEach(element => { element.hidden = false; });
  document.querySelectorAll('.open-external-browser').forEach(link => {
    link.href = href;
    link.textContent = isAndroid ? 'Chrome으로 열기' : '외부 브라우저로 열기';
  });
}
function showInstallGuide() {
  installGuideText.textContent = isKakao
    ? isAndroid
      ? '아래에서 Chrome을 열고 ⋮ 메뉴의 ‘앱 설치’ 또는 ‘홈 화면에 추가’를 선택해 주세요. 열리지 않으면 카카오톡 메뉴에서 다른 브라우저로 열기를 선택해 주세요.'
      : '외부 브라우저로 연 뒤 공유 버튼에서 ‘홈 화면에 추가’를 선택해 주세요. 열리지 않으면 카카오톡 메뉴에서 다른 브라우저로 열기를 선택해 주세요.'
    : isIos
      ? 'Safari에서 공유 버튼을 누른 다음, ‘홈 화면에 추가’를 선택해 주세요.'
      : 'Chrome 우측 상단의 ⋮ 메뉴를 열고 ‘앱 설치’ 또는 ‘홈 화면에 추가’를 선택해 주세요.';
  if (typeof installGuide.showModal === 'function') installGuide.showModal();
  else installGuide.setAttribute('open','');
}
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  updateButtons();
});
for (const button of installButtons) button.addEventListener('click', async () => {
  if (isKakao || !installPrompt) {
    showInstallGuide();
    return;
  }
  const prompt = installPrompt;
  installPrompt = null;
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice?.outcome === 'accepted') installationAccepted = true;
  } catch (error) {
    console.warn('앱 설치 창을 열지 못했습니다.', error);
  } finally {
    updateButtons();
  }
});
document.querySelector('#closeInstallGuide').addEventListener('click', () => installGuide.close());
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  installationAccepted = true;
  updateButtons();
});
updateButtons();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./portal-sw.js').catch(error => {
    console.warn('오프라인 안내를 등록하지 못했습니다.', error);
  });
}
