/**
 * בקר ראשי:
 * - ניתוב בין אזור המורה המוגן לבין 5 הקישורים המבודדים לקהלים / קישור ישיר לפריט
 * - ניהול מלא של כפתור "אחורה" בנייד (History Stack) + שאלת אישור יציאה מהמסך הראשי
 * - ניהול סרגל הנגישות ועדכון אוטומטי של אפליקציית ה-PWA
 */
window.AppController = (function () {
  const LS_A11Y = 'orotrashi_a11y_v1';
  let deferredInstallPrompt = null;
  let a11yOpen = false;

  // ניהול היסטוריה וכפתור אחורה בנייד
  let historyInitialized = false;
  let ignoreNextPop = false;
  let ignoreTimer = null;
  let isExiting = false;
  let rootViewSnapshot = null;

  const a11yState = loadA11yState();

  function loadA11yState() {
    try {
      return Object.assign(
        { size: 'normal', contrast: false, readable: false, links: false },
        JSON.parse(localStorage.getItem(LS_A11Y) || '{}')
      );
    } catch (e) {
      return { size: 'normal', contrast: false, readable: false, links: false };
    }
  }

  function applyA11yState() {
    document.body.classList.toggle('a11y-lg', a11yState.size === 'lg');
    document.body.classList.toggle('a11y-xl', a11yState.size === 'xl');
    document.body.classList.toggle('a11y-contrast', !!a11yState.contrast);
    document.body.classList.toggle('a11y-readable', !!a11yState.readable);
    document.body.classList.toggle('a11y-links', !!a11yState.links);
    try { localStorage.setItem(LS_A11Y, JSON.stringify(a11yState)); } catch (e) {}
  }

  // ==================== ניהול היסטוריית ניווט וכפתור "אחורה" בנייד ====================
  function initHistoryGuard(initialView) {
    if (historyInitialized) return;
    historyInitialized = true;
    rootViewSnapshot = Object.assign({ hub: true, isRootView: true }, initialView || { nav: 'dashboard', subcat: 'all', typeFilter: 'all', search: '' });
    try {
      history.replaceState({ hub: true, isExitGuard: true }, '');
      history.pushState(rootViewSnapshot, '');
    } catch (e) {}
  }

  function pushView(viewState) {
    if (!historyInitialized) {
      initHistoryGuard(viewState);
      return;
    }
    const next = Object.assign({ hub: true }, viewState);
    const cur = history.state;
    if (
      cur && cur.hub && !cur.overlay && !cur.isExitGuard &&
      cur.nav === next.nav &&
      cur.subcat === next.subcat &&
      cur.typeFilter === next.typeFilter &&
      cur.search === next.search
    ) {
      return;
    }
    try { history.pushState(next, ''); } catch (e) {}
  }

  function pushOverlay(name) {
    if (!historyInitialized) {
      initHistoryGuard({ portalMode: true });
    }
    try {
      if (history.state && history.state.overlay === 'drawer' && name === 'modal') {
        history.replaceState({ hub: true, overlay: name }, '');
      } else {
        history.pushState({ hub: true, overlay: name }, '');
      }
    } catch (e) {}
  }

  function popOverlaySilently(name) {
    try {
      if (history.state && history.state.overlay === name) {
        ignoreNextPop = true;
        clearTimeout(ignoreTimer);
        ignoreTimer = setTimeout(() => { ignoreNextPop = false; }, 400);
        history.back();
      }
    } catch (e) {}
  }

  function promptExitFromRoot() {
    // שומרים את המסך הראשי במחסנית בזמן שהשאלה פתוחה
    try {
      history.pushState(rootViewSnapshot || { hub: true, isRootView: true, nav: 'dashboard', subcat: 'all', typeFilter: 'all', search: '' }, '');
    } catch (e) {}
    window.HubModals.openExitConfirmModal({
      onStay: () => {},
      onExit: () => {
        isExiting = true;
        try {
          history.go(-2);
        } catch (e) {
          window.close();
        }
      }
    });
  }

  window.addEventListener('popstate', (e) => {
    if (isExiting) return;
    if (ignoreNextPop) {
      ignoreNextPop = false;
      clearTimeout(ignoreTimer);
      return;
    }

    // 1. אם חלונית הנגישות פתוחה — סוגרים אותה בלבד
    if (a11yOpen) {
      toggleA11yPopover(true, true);
      return;
    }

    // 2. אם חלון אישור היציאה כבר פתוח והמשתמש לחץ שוב אחורה — יוצאים מהאפליקציה
    if (window.HubModals && window.HubModals.isExitModalOpen()) {
      isExiting = true;
      window.HubModals.closeModal(true);
      try { history.back(); } catch (err) { window.close(); }
      return;
    }

    // 3. אם פתוח מודל / צפייה בקובץ / משחק HTML / סל הדפסה / QR — סוגרים אותו וחוזרים למסך
    if (window.HubModals && window.HubModals.isModalOpen()) {
      window.HubModals.closeModal(true);
      return;
    }

    // 4. אם תפריט הצד במובייל פתוח — סוגרים אותו
    if (window.TeacherUI && window.TeacherUI.isSidebarOpen && window.TeacherUI.isSidebarOpen()) {
      window.TeacherUI.closeSidebarFromPop();
      return;
    }

    // 5. אם המשתמש כבר נמצא במסך הראשי (דשבורד נקי) או הגיע לשומר היציאה — שואלים אם לצאת!
    const onCleanMain = window.TeacherUI && window.TeacherUI.isOnCleanDashboard && window.TeacherUI.isOnCleanDashboard();
    if ((e.state && e.state.isExitGuard) || onCleanMain) {
      promptExitFromRoot();
      return;
    }

    // 6. אחרת — משחזרים את הדף/קטגוריה הקודמים מתוך ההיסטוריה
    if (e.state && e.state.hub && e.state.nav && window.TeacherUI && window.TeacherUI.restoreHistoryState) {
      window.TeacherUI.restoreHistoryState(e.state);
      return;
    }

    // גיבוי בטוח: אם חזרנו למצב ללא state בזמן שאנחנו בתוך אזור המורה — חוזרים לדשבורד
    if (window.TeacherUI && window.TeacherUI.restoreHistoryState) {
      window.TeacherUI.restoreHistoryState({ nav: 'dashboard', subcat: 'all', typeFilter: 'all', search: '' });
    }
  });

  // ==================== חלונית נגישות ====================
  function toggleA11yPopover(forceClose = false, fromPopState = false) {
    const existing = document.getElementById('a11y-popover');
    if (forceClose || a11yOpen) {
      if (existing) existing.remove();
      const wasOpen = a11yOpen;
      a11yOpen = false;
      if (wasOpen && !fromPopState) popOverlaySilently('a11y');
      return;
    }

    a11yOpen = true;
    pushOverlay('a11y');
    const pop = document.createElement('div');
    pop.id = 'a11y-popover';
    pop.className = 'a11y-popover';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'הגדרות נגישות');

    const renderPop = () => {
      pop.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
          <h4 style="margin:0;">♿ התאמות נגישות</h4>
          <button class="btn btn-ghost btn-sm" id="a11y-close" style="padding:2px 7px;">✕</button>
        </div>
        <button class="a11y-option ${a11yState.size === 'lg' ? 'active' : ''}" data-a11y="size-lg">
          <span>א+ הגדלת טקסט (גדול)</span><span>${a11yState.size === 'lg' ? '✓' : ''}</span>
        </button>
        <button class="a11y-option ${a11yState.size === 'xl' ? 'active' : ''}" data-a11y="size-xl">
          <span>א++ הגדלת טקסט (גדול מאוד)</span><span>${a11yState.size === 'xl' ? '✓' : ''}</span>
        </button>
        <button class="a11y-option ${a11yState.contrast ? 'active' : ''}" data-a11y="contrast">
          <span>◐ ניגודיות גבוהה</span><span>${a11yState.contrast ? '✓' : ''}</span>
        </button>
        <button class="a11y-option ${a11yState.readable ? 'active' : ''}" data-a11y="readable">
          <span>📖 ריווח קריא ונוח</span><span>${a11yState.readable ? '✓' : ''}</span>
        </button>
        <button class="a11y-option ${a11yState.links ? 'active' : ''}" data-a11y="links">
          <span>🔗 הדגשת קישורים וכפתורים</span><span>${a11yState.links ? '✓' : ''}</span>
        </button>
        <button class="btn btn-secondary btn-sm" id="a11y-reset" style="width:100%;margin-top:6px;">איפוס הגדרות נגישות</button>
      `;

      pop.querySelector('#a11y-close').onclick = () => toggleA11yPopover(true, false);
      pop.querySelector('#a11y-reset').onclick = () => {
        a11yState.size = 'normal';
        a11yState.contrast = false;
        a11yState.readable = false;
        a11yState.links = false;
        applyA11yState();
        renderPop();
      };
      pop.querySelectorAll('[data-a11y]').forEach((btn) => {
        btn.onclick = () => {
          const act = btn.dataset.a11y;
          if (act === 'size-lg') a11yState.size = a11yState.size === 'lg' ? 'normal' : 'lg';
          else if (act === 'size-xl') a11yState.size = a11yState.size === 'xl' ? 'normal' : 'xl';
          else if (act === 'contrast') a11yState.contrast = !a11yState.contrast;
          else if (act === 'readable') a11yState.readable = !a11yState.readable;
          else if (act === 'links') a11yState.links = !a11yState.links;
          applyA11yState();
          renderPop();
        };
      });
    };

    renderPop();
    document.body.appendChild(pop);
  }

  // תמיכה ב-PWA (התקנה כאפליקציה בטלפון + עדכון אוטומטי)
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    syncInstallButton();
  });

  function syncInstallButton() {
    const btn = document.getElementById('btn-pwa-install');
    if (!btn) return;
    if (deferredInstallPrompt) {
      btn.classList.remove('hidden');
      btn.onclick = async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        btn.classList.add('hidden');
      };
    }
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost')) {
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloaded) return;
        reloaded = true;
        window.location.reload();
      });
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => { try { reg.update(); } catch (e) {} })
        .catch(() => {});
    }
  }

  function routeCurrentView() {
    const params = new URLSearchParams(window.location.search);
    const hashRaw = (window.location.hash || '').replace(/^#/, '');
    const hashParams = new URLSearchParams(hashRaw);
    const portalId = params.get('portal') || hashParams.get('portal');
    const itemId = params.get('item') || hashParams.get('item');

    if (portalId) {
      initHistoryGuard({ portalMode: true, portalId });
      window.PortalUI.renderPortal(portalId);
    } else if (itemId) {
      initHistoryGuard({ portalMode: true, itemId });
      window.PortalUI.renderSingleItem(itemId);
    } else {
      window.TeacherUI.init();
    }
  }

  function boot() {
    applyA11yState();
    registerServiceWorker();
    routeCurrentView();
  }

  window.addEventListener('hashchange', routeCurrentView);
  document.addEventListener('DOMContentLoaded', boot);

  return {
    toggleA11yPopover,
    syncInstallButton,
    routeCurrentView,
    initHistoryGuard,
    pushView,
    pushOverlay,
    popOverlaySilently
  };
})();
