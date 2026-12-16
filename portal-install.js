'use strict';

const installButtons = [...document.querySelectorAll('.install-portal')];
const installGuide = document.querySelector('#installGuide');
const installGuideText = document.querySelector('#installGuideText');
let installPrompt = null;
let installationAccepted = false;
const isMobile = () => matchMedia('(max-width: 720px)').matches ||
  /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function updateButtons() {
  for (const button of installButtons) button.hidden = isInstalled() || installationAccepted || (!isMobile() && !installPrompt);
}
function showInstallGuide() {
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  installGuideText.textContent = ios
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
  if (!installPrompt) {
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
