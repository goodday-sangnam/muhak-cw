'use strict';

const installButton = document.querySelector('#installPortal');
let installPrompt;

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});

installButton.addEventListener('click', async () => {
  if (!installPrompt) return;
  const prompt = installPrompt;
  installPrompt = null;
  installButton.hidden = true;
  try {
    await prompt.prompt();
  } catch (error) {
    console.warn('앱 설치 창을 열지 못했습니다.', error);
  }
});

window.addEventListener('appinstalled', () => {
  installPrompt = null;
  installButton.hidden = true;
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./portal-sw.js').catch(error => {
    console.warn('오프라인 안내를 등록하지 못했습니다.', error);
  });
}
