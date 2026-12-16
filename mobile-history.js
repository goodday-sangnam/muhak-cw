(() => {
  'use strict';
  const isMobile = () => matchMedia('(max-width:720px)').matches;
  const key = 'muhakMobileView';
  const originalReplaceState = history.replaceState.bind(history);
  history.replaceState = (state, title, url) => {
    if (isMobile() && url) {
      const current = history.state || state;
      if (location.protocol === 'about:') return originalReplaceState(current, title);
      return originalReplaceState(current, title, url);
    }
    return originalReplaceState(state, title, url);
  };
  const currentPage = () => document.querySelector('.page.active')?.id.replace('page-','') || 'overview';
  const setRoute = route => {
    if (!isMobile() || !route) return;
    if (route.screen === 'home') {
      document.body.classList.remove('mobile-mode');
      document.querySelector('#mobileHome').hidden = false;
      document.querySelector('#mainContent').hidden = true;
      const search = document.querySelector('#appSearch');
      if (search) { search.value = ''; search.dispatchEvent(new Event('input',{bubbles:true})); }
    } else {
      document.body.classList.add('mobile-mode');
      document.querySelector('#mobileHome').hidden = true;
      document.querySelector('#mainContent').hidden = false;
      document.querySelectorAll('.page').forEach(page => page.classList.toggle('active',page.id === `page-${route.page}`));
      document.querySelectorAll('.nav-link').forEach(link => link.classList.toggle('active',link.dataset.page === route.page));
      const title = document.querySelector(`.nav-link[data-page="${route.page}"]`)?.textContent.trim();
      if (title) document.querySelector('#crumbTitle').textContent = title;
      window.scrollTo(0,0);
    }
    window.portalMobileRestoring = true;
    window.dispatchEvent(new CustomEvent('portal-mobile-restore',{detail:route}));
    window.portalMobileRestoring = false;
  };
  const pushRoute = route => history.pushState({[key]:route},'');
  window.portalMobileNavigateSubview = subview => {
    if (!isMobile()) return;
    const active = history.state?.[key];
    pushRoute({screen:'page',page:active?.page || currentPage(),subview});
  };
  window.portalMobileBack = () => {
    if (isMobile()) history.back();
  };
  if (isMobile() && !history.state?.[key]) {
    originalReplaceState({[key]:{screen:'home'}},'');
  }
  document.querySelector('#appGrid')?.addEventListener('click',event => {
    const card = event.target.closest('[data-open]');
    if (isMobile() && card) pushRoute({screen:'page',page:card.dataset.open});
  },true);
  document.querySelector('#mobileHomeButton')?.addEventListener('click',() => {
    if (isMobile() && !document.querySelector('#mainContent').hidden) pushRoute({screen:'home'});
  },true);
  window.addEventListener('popstate',event => {
    if (!isMobile()) return;
    const route = event.state?.[key];
    if (route) setRoute(route);
    else {
      originalReplaceState({[key]:{screen:'home'}},'');
      setRoute({screen:'home'});
    }
  });
  window.addEventListener('resize',() => {
    if (isMobile() && !history.state?.[key]) originalReplaceState({[key]:{screen:'home'}},'');
  });
})();
