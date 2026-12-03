/**
 * ממשק אזור המורה — מוגן בסיסמה, מחובר לסנכרון חי עם Google Drive
 * כולל דשבורד פרשת השבוע, קטגוריות, חיפוש חכם, מועדפים, מצב כיתה, סל הדפסה,
 * מתג ארכיון חירום וניהול 5 הקישורים הנפרדים לתלמידים ולהורים.
 */
window.TeacherUI = (function () {
  const esc = window.HubModals.escapeHtml;

  const state = {
    authenticated: false,
    loading: false,
    classroomMode: false,
    includeArchive: false,
    activeNav: 'dashboard', // 'dashboard' | 'daily' | 'grade-d' | 'grade-b' | 'security' | 'school-projects' | 'other' | 'shares'
    activeSubcat: 'all',
    activeTypeFilter: 'all',
    sortBy: 'modified', // 'modified' | 'name' | 'type'
    searchQuery: '',
    selectedParasha: null, // null = אוטומטי לפי פרשת השבוע הנוכחית
    yearId: window.HUB_CONFIG.DEFAULT_YEAR_ID,
    yearLabel: window.HUB_CONFIG.DEFAULT_YEAR_LABEL,
    years: [],
    rawFiles: [],
    cards: [],
    stats: {},
    pins: [],
    shares: [],
    cartIds: new Set(),
    otherYearNeedsLive: false,
    scannedAt: '',
    visibleLimit: 60,
    sidebarOpen: false
  };

  function getRoot() {
    return document.getElementById('app-root');
  }

  function init() {
    checkExistingSession();
  }

  async function checkExistingSession() {
    const root = getRoot();
    root.innerHTML = `
      <div class="login-screen">
        <div style="text-align:center;">
          <div class="spinner" style="margin-bottom:12px;"></div>
          <div style="color:var(--navy-900);font-weight:600;">טוען את מרכז ההוראה...</div>
        </div>
      </div>
    `;
    const valid = await window.HubAPI.verifySession();
    if (valid) {
      state.authenticated = true;
      await loadYearCatalog(state.yearId, false);
    } else {
      renderLoginScreen();
    }
  }

  function renderLoginScreen(errorMsg = '') {
    document.body.classList.remove('classroom-mode');
    const isLive = window.HubAPI.isLiveMode();
    const root = getRoot();

    root.innerHTML = `
      <main class="login-screen">
        <section class="login-card" aria-label="כניסת מורה">
          <div class="login-header">
            <div class="login-emblem">
              <img src="./icons/icon-512.svg" alt="סמל אורות רש&quot;י"/>
            </div>
            <h1>${esc(window.HUB_CONFIG.SITE_TITLE)}</h1>
            <p>${esc(window.HUB_CONFIG.SITE_SUBTITLE)}</p>
          </div>

          <div class="login-body">
            ${errorMsg ? `<div class="login-error">${esc(errorMsg)}</div>` : ''}
            <form id="teacher-login-form">
              <div class="form-field">
                <label for="login-password">סיסמת כניסה למורה</label>
                <input
                  class="input"
                  id="login-password"
                  type="password"
                  required
                  autofocus
                  autocomplete="current-password"
                  placeholder="הזן סיסמה..."
                />
              </div>

              <div class="checkbox-row">
                <label>
                  <input type="checkbox" id="login-remember"/>
                  <span>זכור אותי במחשב זה</span>
                </label>
                <span style="font-size:0.78rem;color:var(--ink-400);">במחשב כיתתי עדיף לא לסמן</span>
              </div>

              <button type="submit" class="btn btn-primary btn-lg" id="login-submit-btn" style="width:100%;">
                🔐 כניסה למרכז ההוראה
              </button>
            </form>

            ${!isLive ? `
              <div class="login-mode-note">
                <strong>שלב אחרון להפעלת האתר:</strong><br/>
                לחץ למטה על <strong>⚙ חיבור Apps Script</strong> והדבק את כתובת ה-Web App שיצרת ב-Google Apps Script (או שלח אותה לעדכון קבוע ב-<code>js/config.js</code>).
              </div>
            ` : `
              <div class="login-mode-note" style="background:var(--success-bg);border-color:#A7F3D0;">
                <strong>🟢 מחובר לסנכרון חי עם Google Drive</strong><br/>
                האימות מתבצע בצורה מאובטחת בשרת Google Apps Script האישי שלך.
              </div>
            `}

            <div class="login-footer-actions">
              <button type="button" class="btn btn-ghost btn-sm" id="login-connect-btn">⚙ חיבור Apps Script</button>
              <button type="button" class="btn btn-ghost btn-sm" id="login-a11y-btn">♿ נגישות</button>
            </div>
          </div>
        </section>
      </main>
    `;

    document.getElementById('login-connect-btn').onclick = () => window.HubModals.openSettingsModal();
    document.getElementById('login-a11y-btn').onclick = () => window.AppController.toggleA11yPopover();

    document.getElementById('teacher-login-form').onsubmit = async (e) => {
      e.preventDefault();
      const pw = document.getElementById('login-password').value;
      const remember = document.getElementById('login-remember').checked;
      const btn = document.getElementById('login-submit-btn');
      btn.disabled = true;
      btn.textContent = 'מאמת סיסמה...';
      try {
        const res = await window.HubAPI.login(pw, remember);
        if (res && res.ok) {
          state.authenticated = true;
          await loadYearCatalog(state.yearId, false);
        } else {
          renderLoginScreen(res && res.error ? res.error : 'סיסמה שגויה');
        }
      } catch (err) {
        renderLoginScreen('שגיאת תקשורת: ' + err.message);
      }
    };
  }

  async function loadYearCatalog(yearId, forceRefresh = false) {
    if (window.AppController && window.AppController.initHistoryGuard) {
      window.AppController.initHistoryGuard({ nav: state.activeNav, subcat: state.activeSubcat, typeFilter: state.activeTypeFilter, search: state.searchQuery });
    }
    state.loading = true;
    renderWorkspace();
    try {
      const res = await window.HubAPI.getCatalog(yearId, forceRefresh);
      if (res && res.unauthorized) {
        state.authenticated = false;
        renderLoginScreen('פג תוקף ההתחברות. אנא הזן סיסמה שוב.');
        return;
      }
      if (!res || !res.ok) {
        window.HubModals.showToast(res && res.error ? res.error : 'שגיאה בטעינת הדרייב', 'error');
        state.loading = false;
        renderWorkspace();
        return;
      }
      state.yearId = res.yearId || yearId;
      state.yearLabel = res.yearLabel || state.yearLabel;
      state.years = res.years || [];
      state.rawFiles = res.files || [];
      state.pins = Array.isArray(res.pins) ? res.pins : [];
      state.shares = Array.isArray(res.shares) ? res.shares : [];
      state.otherYearNeedsLive = !!res.otherYearNeedsLive;
      state.scannedAt = res.scannedAt || '';
      reprocessCatalog();
      if (forceRefresh) {
        window.HubModals.showToast(`הסנכרון מתיקיית ${state.yearLabel} הושלם (${state.stats.activeCards} פריטים נקיים)!`, 'success');
      }
    } catch (err) {
      window.HubModals.showToast('שגיאה בסנכרון: ' + err.message, 'error');
    } finally {
      state.loading = false;
      renderWorkspace();
    }
  }

  function reprocessCatalog() {
    const processed = window.CatalogProcessor.processCatalog(state.rawFiles, {
      includeArchive: state.includeArchive
    });
    state.cards = processed.cards;
    state.stats = processed.stats;
  }

  function getVisibleCards() {
    return state.classroomMode ? state.cards.filter((c) => !c.sensitive) : state.cards;
  }

  function isSharedCard(card) {
    return state.shares.some((s) => s.fileId === card.id || (card.paired && s.fileId === card.paired.id));
  }

  function getCategoryCount(catId) {
    const list = getVisibleCards();
    if (catId === 'dashboard') return list.length;
    return list.filter((c) => c.categoryId === catId).length;
  }

  function getNavIcon(id) {
    const map = {
      dashboard: '🏠',
      daily: '🧰',
      'grade-d': '📘',
      'grade-b': '📗',
      security: '🛡️',
      'school-projects': '✨',
      other: '📁',
      shares: '📢'
    };
    return map[id] || '📄';
  }

  function renderWorkspace() {
    const root = getRoot();
    const isLive = window.HubAPI.isLiveMode();
    const visibleCards = getVisibleCards();

    const navCategories = window.CatalogProcessor.CATEGORIES.filter((cat) => {
      if (state.classroomMode && cat.sensitive) return false;
      if (cat.id === 'other' && getCategoryCount('other') === 0) return false;
      return true;
    });

    const mainHtml = state.loading
      ? `<div class="empty-state" style="padding:72px 24px;">
          <div class="spinner" style="margin-bottom:14px;"></div>
          <h3>מסנכרן קבצים מתיקיית ${esc(state.yearLabel)}...</h3>
          <p>מסנן ארכיון, גרסאות קודמות וכפילויות ומסדר בקטגוריות.</p>
        </div>`
      : (state.activeNav === 'shares'
          ? renderSharesManagerView()
          : (state.searchQuery.trim()
              ? renderSearchView(visibleCards)
              : (state.activeNav === 'dashboard'
                  ? renderDashboardView(visibleCards)
                  : (state.activeNav === 'recent'
                      ? renderRecentAllView(visibleCards)
                      : renderCategoryView(visibleCards)))));

    root.innerHTML = `
      <div class="teacher-shell">
        <div class="sidebar-overlay ${state.sidebarOpen ? 'open' : ''}" id="sidebar-overlay"></div>

        <aside class="sidebar ${state.sidebarOpen ? 'open' : ''}" aria-label="תפריט קטגוריות">
          <div class="sidebar-brand">
            <img src="./icons/icon-512.svg" alt="אורות רש&quot;י"/>
            <div class="sidebar-brand-text">
              <h2>${esc(window.HUB_CONFIG.SITE_TITLE)}</h2>
              <span>אורות רש"י • ${esc(state.yearLabel)}</span>
            </div>
          </div>

          <div class="sidebar-section-title">ניווט וקטגוריות</div>
          <ul class="nav-list">
            ${navCategories.map((cat) => `
              <li>
                <button class="nav-item ${state.activeNav === cat.id && !state.searchQuery ? 'active' : ''}" data-nav="${cat.id}">
                  <span>${getNavIcon(cat.id)}</span>
                  <span>${esc(cat.label)}</span>
                  <span class="nav-count">${getCategoryCount(cat.id)}</span>
                </button>
              </li>
            `).join('')}
          </ul>

          <div class="sidebar-section-title">שיתוף לקהלים (ללא סיסמה)</div>
          <ul class="nav-list">
            <li>
              <button class="nav-item ${state.activeNav === 'shares' && !state.searchQuery ? 'active' : ''}" data-nav="shares">
                <span>📢</span>
                <span>שיתופים וקישורים</span>
                <span class="nav-count">${state.shares.length}</span>
              </button>
            </li>
          </ul>

          <div class="sidebar-footer">
            <div class="sync-status-pill">
              <span class="sync-dot ${isLive ? '' : 'demo'}"></span>
              <span>${isLive ? 'סנכרון חי עם Google Drive' : 'מצב תצוגה מקדימה (תשפ"ז)'}</span>
            </div>
            <button class="nav-item" id="btn-open-settings" style="padding:8px 10px;">
              <span>⚙</span><span>הגדרות, דרייב וארכיון</span>
            </button>
            <button class="nav-item" id="btn-sidebar-classroom" style="padding:8px 10px;">
              <span>📺</span><span>${state.classroomMode ? 'צא ממצב כיתה' : 'מצב הקרנה לכיתה'}</span>
            </button>
            <button class="nav-item hidden" id="btn-pwa-install" style="padding:8px 10px;">
              <span>📲</span><span>התקן כאפליקציה</span>
            </button>
          </div>
        </aside>

        <header class="topbar">
          <button class="btn btn-secondary btn-icon mobile-menu-btn" id="btn-mobile-menu" aria-label="תפריט">☰</button>

          <div class="search-wrap">
            <span class="search-icon">🔍</span>
            <input
              type="search"
              id="global-search-input"
              value="${esc(state.searchQuery)}"
              placeholder="חיפוש מהיר לפי שם קובץ, פרשה, כיתה או נושא..."
              aria-label="חיפוש קבצים"
            />
            ${state.searchQuery ? '<button class="search-clear" id="btn-clear-search" aria-label="נקה חיפוש">✕</button>' : ''}
          </div>

          <div class="topbar-controls">
            <select class="year-select" id="year-selector" aria-label="בחירת שנת לימודים" title="מעבר בין שנות לימוד">
              ${(state.years.length ? state.years : [{ id: state.yearId, label: state.yearLabel }]).map((y) =>
                `<option value="${esc(y.id)}" ${y.id === state.yearId ? 'selected' : ''}>שנת ${esc(y.label)}</option>`
              ).join('')}
            </select>

            <button class="btn btn-secondary btn-sm" id="btn-refresh-drive" title="רענן קבצים חדשים מגוגל דרייב">
              🔄 <span class="hide-mobile">רענן מדרייב</span>
            </button>

            <button class="btn ${state.classroomMode ? 'btn-gold' : 'btn-secondary'} btn-sm" id="btn-classroom-mode" title="מצב הקרנה לכיתה — מסתיר קבצים רגישים">
              📺 <span class="hide-mobile">${state.classroomMode ? 'צא ממצב כיתה' : 'מצב כיתה'}</span>
            </button>

            <button class="btn btn-secondary btn-sm cart-btn" id="btn-print-cart" title="סל הדפסה מהיר לשיעור">
              🖨 <span class="hide-mobile">סל הדפסה</span>
              ${state.cartIds.size > 0 ? `<span class="cart-count">${state.cartIds.size}</span>` : ''}
            </button>

            <button class="btn btn-ghost btn-icon" id="btn-a11y" title="הגדרות נגישות" aria-label="נגישות">♿</button>

            <button class="btn btn-danger btn-sm" id="btn-quick-logout" title="יציאה מהירה ונעילת האתר">
              🔒 <span class="hide-mobile">יציאה</span>
            </button>
          </div>
        </header>

        <main class="main-content">
          ${!isLive ? `
            <div class="demo-banner">
              <div>
                <strong>מצב תצוגה מקדימה פעיל:</strong> מוצגים כל <strong>${state.stats.activeCards || 0}</strong> הפריטים האמיתיים והמסוננים מתיקיית <code>אורות רשי תשפז</code> שלך (אחרי ניקוי ${(state.stats.archiveCount || 0) + (state.stats.oldCount || 0) + (state.stats.supersededCount || 0)} קבצי ארכיון וכפילויות וצימוד ${state.stats.pairedCount || 0} צמדי Word+PDF).
              </div>
              <button class="btn btn-primary btn-sm" id="btn-banner-setup">☁ חבר סנכרון חי לדרייב</button>
            </div>
          ` : ''}

          ${state.classroomMode ? `
            <div class="classroom-banner">
              <div>
                <strong>📺 מצב הקרנה לכיתה פעיל</strong> — קטגוריות וקבצים רגישים (ביטחון, ציונים, מבדקים, תשובונים, השעיה ומעקב הורים) מוסתרים כעת מהמסך.
              </div>
              <button class="btn btn-secondary btn-sm" id="btn-exit-classroom">חזור למצב מורה מלא</button>
            </div>
          ` : ''}

          ${state.includeArchive ? `
            <div class="archive-banner">
              <div>
                <strong>🗂 מתג חירום פעיל:</strong> מוצגים גם קבצי ארכיון, גרסאות קודמות וקבצים טכניים (מסומנים בתגית כתומה).
              </div>
              <button class="btn btn-secondary btn-sm" id="btn-hide-archive">החזר לתצוגה נקייה</button>
            </div>
          ` : ''}

          ${state.otherYearNeedsLive ? `
            <div class="empty-state">
              <div style="font-size:2.4rem;">📅</div>
              <h3>תיקיית שנת ${esc(state.yearLabel)} מוכנה לסנכרון חי!</h3>
              <p>במצב תצוגה מקדימה נסרקה שנת תשפ"ז בלבד. ברגע שתחבר את Google Apps Script, מעבר לכל שנה קודמת (תשפ"ג–תשפ"ו) או עתידית (תשפ"ח+) יטען את כל תיקיותיה בשידור חי!</p>
              <div style="display:flex;gap:10px;justify-content:center;margin-top:16px;flex-wrap:wrap;">
                <button class="btn btn-primary" id="btn-back-tshpz">חזור לשנת תשפ"ז</button>
                <button class="btn btn-gold" id="btn-connect-from-year">חבר Google Apps Script</button>
              </div>
            </div>
          ` : mainHtml}
        </main>

        <nav class="mobile-bottom-nav" aria-label="ניווט מהיר בנייד">
          <button class="mob-nav-btn ${state.activeNav === 'dashboard' && !state.searchQuery ? 'active' : ''}" data-nav="dashboard">
            <span class="mob-nav-ico">🏠</span><span>ראשי</span>
          </button>
          <button class="mob-nav-btn ${state.activeNav === 'grade-d' && !state.searchQuery ? 'active' : ''}" data-nav="grade-d">
            <span class="mob-nav-ico">📘</span><span>כיתה ד׳</span>
          </button>
          <button class="mob-nav-btn ${state.activeNav === 'grade-b' && !state.searchQuery ? 'active' : ''}" data-nav="grade-b">
            <span class="mob-nav-ico">📗</span><span>כיתה ב׳</span>
          </button>
          <button class="mob-nav-btn ${state.activeNav === 'school-projects' && !state.searchQuery ? 'active' : ''}" data-nav="school-projects">
            <span class="mob-nav-ico">✨</span><span>ביה"ס</span>
          </button>
          <button class="mob-nav-btn ${state.activeNav === 'shares' && !state.searchQuery ? 'active' : ''}" data-nav="shares">
            <span class="mob-nav-ico">📢</span><span>שיתופים</span>
          </button>
        </nav>
      </div>
    `;

    bindWorkspaceEvents();
  }

  // ==================== תצוגת דשבורד ראשי ====================
  function renderDashboardView(visibleCards) {
    const upcoming = window.ParashaEngine.getUpcomingParasha();
    const activeParashaNames = state.selectedParasha ? [state.selectedParasha] : upcoming.names;
    const activeParashaLabel = state.selectedParasha || upcoming.display;
    const parashaMatches = visibleCards.filter((c) => window.ParashaEngine.fileMatchesParasha(c, activeParashaNames));
    const allParashot = window.ParashaEngine.getAllParashot();

    const pinnedCards = visibleCards.filter((c) => state.pins.includes(c.id));
    const interactiveApps = visibleCards.filter((c) => c.typeInfo.interactive).slice(0, 6);
    const recentCards = [...visibleCards]
      .filter((c) => c.status === 'active')
      .sort((a, b) => String(b.modifiedTime).localeCompare(String(a.modifiedTime)))
      .slice(0, 10);

    const hebrewToday = window.ParashaEngine.formatHebrewDate();

    return `
      <!-- אזור פרשת השבוע האוטומטי -->
      <section class="parasha-hero" aria-label="חומרים לפרשת השבוע">
        <div class="parasha-hero-top">
          <div class="parasha-title-group">
            <h1>פרשת השבוע: פרשת ${esc(activeParashaLabel)}</h1>
            <div class="parasha-meta">
              ${esc(hebrewToday)} • נמצאו <strong>${parashaMatches.length}</strong> חומרים מוכנים בדרייב שלך לפרשה זו
              ${state.selectedParasha ? ' (בחירה ידנית)' : ' (זוהה אוטומטית לפי לוח ארץ ישראל)'}
            </div>
          </div>
          <div class="parasha-selector-wrap">
            <select class="parasha-select" id="parasha-picker" aria-label="בחירת פרשה">
              <option value="">פרשת השבוע הנוכחית (${esc(upcoming.display)})</option>
              ${allParashot.map((p) => `<option value="${esc(p.name)}" ${state.selectedParasha === p.name ? 'selected' : ''}>${esc(p.book)} — ${esc(p.name)}</option>`).join('')}
            </select>
          </div>
        </div>

        ${parashaMatches.length > 0 ? `
          <div class="parasha-items-strip">
            ${parashaMatches.slice(0, 8).map((c) => `
              <div class="parasha-mini-card">
                <div class="parasha-mini-title">${esc(c.displayName)}</div>
                <div class="parasha-mini-sub">${esc(c.subcategory)} • ${esc(c.paired ? 'PDF + Word' : c.typeInfo.short)}</div>
                <div class="parasha-mini-actions">
                  <button class="btn-mini" data-action="view" data-id="${c.id}">${c.typeInfo.interactive ? '▶ הפעל' : '👁 צפה'}</button>
                  <button class="btn-mini" data-action="download" data-id="${c.id}">⬇ הורד</button>
                  ${c.paired ? `<button class="btn-mini" data-action="download-paired" data-id="${c.id}">⬇ Word</button>` : ''}
                  ${!state.classroomMode ? `<button class="btn-mini" data-action="share" data-id="${c.id}">📢 שתף</button>` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        ` : `<div style="opacity:0.86;font-size:0.92rem;">לא נמצאו קבצים עם שם הפרשה "${esc(activeParashaLabel)}" בתיקיית ${esc(state.yearLabel)}. ניתן לבחור פרשה אחרת מהתפריט משמאל.</div>`}
      </section>

      <!-- אריחי קיצור מהיר לקטגוריות -->
      <section class="quick-stats-row" aria-label="קיצורים לקטגוריות">
        <button class="stat-tile" data-jump="grade-d">
          <div class="stat-tile-num">${getCategoryCount('grade-d')}</div>
          <div class="stat-tile-label">📘 כיתה ד׳ — חינוך והוראה</div>
        </button>
        <button class="stat-tile" data-jump="grade-b">
          <div class="stat-tile-num">${getCategoryCount('grade-b')}</div>
          <div class="stat-tile-label">📗 כיתה ב׳ — תורה והלכה</div>
        </button>
        <button class="stat-tile" data-jump="school-projects">
          <div class="stat-tile-num">${getCategoryCount('school-projects')}</div>
          <div class="stat-tile-label">✨ יוזמות בית ספריות (א׳–ו׳)</div>
        </button>
        ${!state.classroomMode ? `
          <button class="stat-tile" data-jump="security">
            <div class="stat-tile-num">${getCategoryCount('security')}</div>
            <div class="stat-tile-label">🛡️ ביטחון ובטיחות</div>
          </button>
          <button class="stat-tile" data-jump="shares">
            <div class="stat-tile-num">${state.shares.length}</div>
            <div class="stat-tile-label">📢 משותף לתלמידים והורים</div>
          </button>
        ` : ''}
      </section>

      <!-- מועדפים / מוצמדים לראש -->
      ${pinnedCards.length > 0 ? `
        <section class="section-block">
          <div class="section-header">
            <h2>⭐ מוצמדים ומועדפים לגישה מיידית</h2>
          </div>
          <div class="files-grid">
            ${pinnedCards.map(renderFileCard).join('')}
          </div>
        </section>
      ` : ''}

      <!-- אפליקציות ומשחקים אינטראקטיביים להפעלה ישירה -->
      ${interactiveApps.length > 0 ? `
        <section class="section-block">
          <div class="section-header">
            <h2>🎮 אפליקציות, משחקים וחדרי בריחה להפעלה ישירה באתר</h2>
            <button class="btn btn-secondary btn-sm" id="btn-see-all-html">הצג את כל משחקי ה-HTML (${visibleCards.filter((c) => c.typeInfo.interactive).length})</button>
          </div>
          <div class="files-grid">
            ${interactiveApps.map(renderFileCard).join('')}
          </div>
        </section>
      ` : ''}

      <!-- עודכנו ונוספו לאחרונה -->
      <section class="section-block">
        <div class="section-header">
          <h2>🕒 נוספו ועודכנו לאחרונה (כלל הקטגוריות)</h2>
          <button class="btn btn-secondary btn-sm" id="btn-see-all-recent">הצג הכל לפי תאריך (${visibleCards.length})</button>
        </div>
        <div class="files-grid">
          ${recentCards.map(renderFileCard).join('')}
        </div>
      </section>
    `;
  }

  // ==================== תצוגת כל הקבצים האחרונים (כללי, לפי תאריך) ====================
  function renderRecentAllView(visibleCards) {
    let list = [...visibleCards]
      .filter((c) => c.status === 'active')
      .sort((a, b) => String(b.modifiedTime).localeCompare(String(a.modifiedTime)));

    const tf = state.activeTypeFilter;
    if (tf !== 'all') {
      list = applyTypeFilterOnly(list, tf);
    }
    const shown = list.slice(0, state.visibleLimit);

    return `
      <div class="section-header" style="margin-bottom:14px;">
        <div>
          <h1>🕒 כל הקבצים האחרונים שנוספו ועודכנו</h1>
          <div class="section-subtitle">${list.length} פריטים בשנת ${esc(state.yearLabel)} — מהחדש ביותר לישן</div>
        </div>
      </div>
      ${renderTypeFilterBar(list)}
      ${shown.length === 0 ? `
        <div class="empty-state">
          <h3>לא נמצאו פריטים בסינון הנוכחי</h3>
        </div>
      ` : `
        <div class="files-grid">${shown.map(renderFileCard).join('')}</div>
        ${list.length > state.visibleLimit ? `
          <div style="text-align:center;margin-top:22px;">
            <button class="btn btn-secondary" id="btn-load-more">הצג עוד (${list.length - state.visibleLimit} נוספים)</button>
          </div>
        ` : ''}
      `}
    `;
  }

  // ==================== תצוגת קטגוריה ====================
  function renderCategoryView(visibleCards) {
    const cat = window.CatalogProcessor.CATEGORIES.find((c) => c.id === state.activeNav) || { label: 'קבצים' };
    const inCat = visibleCards.filter((c) => c.categoryId === state.activeNav);

    // איסוף תתי-קטגוריות עם ספירה
    const subMap = new Map();
    for (const c of inCat) {
      subMap.set(c.subcategory, (subMap.get(c.subcategory) || 0) + 1);
    }
    const subcats = Array.from(subMap.entries()).sort((a, b) => a[0].localeCompare(b[0], 'he'));

    let filtered = inCat;
    if (state.activeSubcat !== 'all') {
      filtered = filtered.filter((c) => c.subcategory === state.activeSubcat);
    }
    filtered = applyTypeFilterAndSort(filtered);

    const shown = filtered.slice(0, state.visibleLimit);

    return `
      <div class="section-header" style="margin-bottom:14px;">
        <div>
          <h1>${getNavIcon(cat.id)} ${esc(cat.label)}</h1>
          <div class="section-subtitle">${filtered.length} פריטים ${state.activeSubcat !== 'all' ? 'בתת-קטגוריה: ' + esc(state.activeSubcat) : `בשנת ${esc(state.yearLabel)}`} • מוצגים מהחדש ביותר לישן</div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <select class="select" id="sort-select" style="width:auto;padding:7px 14px 7px 26px;font-size:0.86rem;">
            <option value="modified" ${state.sortBy === 'modified' ? 'selected' : ''}>מיון: נוספו/עודכנו לאחרונה</option>
            <option value="name" ${state.sortBy === 'name' ? 'selected' : ''}>מיון: שם (א׳–ת׳)</option>
            <option value="type" ${state.sortBy === 'type' ? 'selected' : ''}>מיון: סוג קובץ</option>
          </select>
        </div>
      </div>

      ${subcats.length > 1 ? `
        <div class="chips-bar" aria-label="תתי-קטגוריות">
          <button class="chip ${state.activeSubcat === 'all' ? 'active' : ''}" data-subcat="all">
            הכל <span class="chip-cnt">(${inCat.length})</span>
          </button>
          ${subcats.map(([name, cnt]) => `
            <button class="chip ${state.activeSubcat === name ? 'active' : ''}" data-subcat="${esc(name)}">
              ${esc(name)} <span class="chip-cnt">(${cnt})</span>
            </button>
          `).join('')}
        </div>
      ` : ''}

      ${renderTypeFilterBar(inCat)}

      ${shown.length === 0 ? `
        <div class="empty-state">
          <h3>לא נמצאו פריטים בסינון הנוכחי</h3>
          <p>נסו לבחור סוג קובץ אחר או לאפס את הסינון.</p>
        </div>
      ` : `
        <div class="files-grid">
          ${shown.map(renderFileCard).join('')}
        </div>
        ${filtered.length > state.visibleLimit ? `
          <div style="text-align:center;margin-top:22px;">
            <button class="btn btn-secondary" id="btn-load-more">הצג עוד (${filtered.length - state.visibleLimit} נוספים)</button>
          </div>
        ` : ''}
      `}
    `;
  }

  // ==================== תצוגת חיפוש חכם ====================
  function renderSearchView(visibleCards) {
    const q = window.ParashaEngine.normalizeText(state.searchQuery);
    const terms = q.split(' ').filter(Boolean);
    let matches = visibleCards.filter((c) => {
      const hay = window.ParashaEngine.normalizeText(`${c.displayName} ${c.name} ${c.path} ${c.subcategory} ${c.typeInfo.label}`);
      return terms.every((t) => hay.includes(t));
    });
    matches = applyTypeFilterAndSort(matches);
    const shown = matches.slice(0, state.visibleLimit);

    return `
      <div class="section-header">
        <div>
          <h1>🔍 תוצאות חיפוש עבור "${esc(state.searchQuery)}"</h1>
          <div class="section-subtitle">נמצאו ${matches.length} פריטים מתאימים בשנת ${esc(state.yearLabel)}</div>
        </div>
        <button class="btn btn-secondary btn-sm" id="btn-clear-search-2">✕ נקה חיפוש</button>
      </div>
      ${renderTypeFilterBar(matches)}
      ${shown.length === 0 ? `
        <div class="empty-state">
          <h3>לא נמצאו תוצאות</h3>
          <p>נסו לחפש מילה אחרת, שם פרשה (למשל "ואתחנן" או "וישב") או סוג קובץ.</p>
        </div>
      ` : `
        <div class="files-grid">${shown.map(renderFileCard).join('')}</div>
        ${matches.length > state.visibleLimit ? `
          <div style="text-align:center;margin-top:22px;">
            <button class="btn btn-secondary" id="btn-load-more">הצג עוד (${matches.length - state.visibleLimit} נוספים)</button>
          </div>
        ` : ''}
      `}
    `;
  }

  function renderTypeFilterBar(list) {
    const filters = [
      { id: 'all', label: 'כל הסוגים' },
      { id: 'recent14', label: '🆕 נוספו לאחרונה (14 ימים)' },
      { id: 'html', label: '🎮 משחקים ואפליקציות' },
      { id: 'doc', label: '📝 Word / Docs' },
      { id: 'pdf', label: '📕 PDF' },
      { id: 'slides', label: '📊 מצגות' },
      { id: 'sheet', label: '📈 גיליונות' },
      { id: 'image', label: '🎨 ציורים ותמונות' }
    ];
    return `
      <div class="chips-bar" style="margin-bottom:18px;" aria-label="סינון לפי סוג קובץ">
        ${filters.map((f) => `
          <button class="chip ${state.activeTypeFilter === f.id ? 'active' : ''}" data-type-filter="${f.id}" style="font-size:0.8rem;padding:5px 11px;">
            ${f.label}
          </button>
        `).join('')}
      </div>
    `;
  }

  function applyTypeFilterOnly(list, tf) {
    const cutoff14 = Date.now() - 14 * 24 * 60 * 60 * 1000;
    return list.filter((c) => {
      if (tf === 'recent14') {
        const ms = c.modifiedTime ? Date.parse(c.modifiedTime) : 0;
        return ms >= cutoff14;
      }
      const t = c.typeInfo.type;
      const pt = c.paired ? c.paired.typeInfo.type : '';
      if (tf === 'html') return t === 'html';
      if (tf === 'pdf') return t === 'pdf' || pt === 'pdf';
      if (tf === 'doc') return t === 'word' || t === 'gdoc' || pt === 'word' || pt === 'gdoc';
      if (tf === 'slides') return t === 'slides' || t === 'gslide' || pt === 'slides' || pt === 'gslide';
      if (tf === 'sheet') return t === 'excel' || t === 'gsheet';
      if (tf === 'image') return t === 'image';
      return true;
    });
  }

  function applyTypeFilterAndSort(list) {
    let out = state.activeTypeFilter !== 'all' ? applyTypeFilterOnly(list, state.activeTypeFilter) : list;
    out = [...out];
    out.sort((a, b) => {
      const aPin = state.pins.includes(a.id) ? 1 : 0;
      const bPin = state.pins.includes(b.id) ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      if (state.sortBy === 'name') return a.displayName.localeCompare(b.displayName, 'he');
      if (state.sortBy === 'type') return a.typeInfo.short.localeCompare(b.typeInfo.short, 'he');
      return String(b.modifiedTime).localeCompare(String(a.modifiedTime));
    });
    return out;
  }

  // ==================== כרטיסיית קובץ אחת ====================
  function renderFileCard(card) {
    const pinned = state.pins.includes(card.id);
    const inCart = state.cartIds.has(card.id);
    const shared = isSharedCard(card);
    const ti = card.typeInfo;
    const isArchived = card.status !== 'active';

    const statusBadge = isArchived
      ? `<span class="badge badge-archive">${card.status === 'archive' ? 'ארכיון' : (card.status === 'superseded' ? 'גרסה קודמת' : (card.status === 'technical' ? 'טכני' : 'ישן'))}</span>`
      : '';

    const typeBadge = card.paired
      ? `<span class="badge badge-pdf">PDF</span><span class="badge badge-${card.paired.typeInfo.type}">+ ${esc(card.paired.typeInfo.short)}</span>`
      : `<span class="badge badge-${ti.type}">${esc(ti.short)}</span>`;

    const primaryAction = ti.interactive
      ? `<button class="btn btn-primary" data-action="view" data-id="${card.id}">▶ הפעל באתר</button>`
      : (ti.type === 'gsheet'
          ? `<button class="btn btn-primary" data-action="view" data-id="${card.id}">📊 צפה בטבלה</button>`
          : (card.paired
              ? `<button class="btn btn-primary" data-action="view" data-id="${card.id}">👁 צפייה והדפסה (PDF)</button>`
              : `<button class="btn btn-primary" data-action="view" data-id="${card.id}">👁 צפייה</button>`));

    const secondaryAction = card.paired
      ? `<button class="btn btn-secondary" data-action="download-paired" data-id="${card.id}">⬇ עריכה (${esc(card.paired.typeInfo.short)})</button>`
      : `<button class="btn btn-secondary" data-action="download" data-id="${card.id}">⬇ הורדה</button>`;

    const extraGoogleBtn = (ti.isGoogle && !state.classroomMode)
      ? `<a class="btn btn-ghost" href="${esc(card.webViewLink)}" target="_blank" rel="noopener" title="פתח לעריכה בגוגל דרייב">ערוך בגוגל ↗</a>`
      : '';

    const shareBtn = !state.classroomMode
      ? `<button class="btn btn-ghost" data-action="share" data-id="${card.id}" title="שתף לאזור תלמידים או הורים">📢 שתף</button>`
      : '';

    return `
      <article class="file-card ${pinned ? 'is-pinned' : ''} ${isArchived ? 'is-archived' : ''}">
        <div class="file-card-head">
          <div class="file-badges">
            ${typeBadge}
            ${card.isRecent && !isArchived ? '<span class="badge badge-new">🆕 חדש</span>' : ''}
            ${shared ? '<span class="badge badge-shared">✓ משותף</span>' : ''}
            ${statusBadge}
          </div>
          <div class="card-util-btns">
            <button class="icon-toggle ${pinned ? 'active' : ''}" data-action="pin" data-id="${card.id}" title="${pinned ? 'הסר ממועדפים' : 'הצמד למועדפים'}">★</button>
            ${(ti.printable || card.paired) ? `<button class="icon-toggle ${inCart ? 'in-cart' : ''}" data-action="cart" data-id="${card.id}" title="${inCart ? 'הסר מסל ההדפסה' : 'הוסף לסל ההדפסה'}">🖨</button>` : ''}
          </div>
        </div>

        <h3 class="file-title">${esc(card.displayName)}</h3>

        <div class="file-meta">
          <span>📂 ${esc(card.folderLeaf && !card.subcategory.includes(card.folderLeaf) && card.folderLeaf !== 'כיתה ד' && card.folderLeaf !== 'כיתה ב' && card.folderLeaf !== 'ביטחון' ? `${card.subcategory} › ${card.folderLeaf}` : card.subcategory)}</span>
          ${card.modifiedTime ? `<span>🗓 ${window.CatalogProcessor.formatDateHe(card.modifiedTime)}</span>` : ''}
          ${card.size > 0 ? `<span>${window.CatalogProcessor.formatSize(card.size)}</span>` : ''}
        </div>

        <div class="file-actions">
          ${primaryAction}
          ${secondaryAction}
          ${extraGoogleBtn}
          ${shareBtn}
        </div>
      </article>
    `;
  }

  // ==================== תצוגת ניהול שיתופים ו-5 הקישורים הנפרדים לקהלים ====================
  function renderSharesManagerView() {
    const portals = Object.values(window.HUB_CONFIG.PORTALS);

    return `
      <div class="section-header" style="margin-bottom:18px;">
        <div>
          <h1>📢 שיתוף לתלמידים ולהורים — קישורים נפרדים לחלוטין</h1>
          <div class="section-subtitle">לכל כיתה וקהל יש קישור עצמאי משלו ללא סיסמה וללא שום מעבר לקהלים אחרים או לחומרי המורה.</div>
        </div>
        <button class="btn btn-primary" id="btn-new-announcement">➕ פרסם הודעה או קישור חדש</button>
      </div>

      <h2 style="font-size:1.05rem;color:var(--navy-900);margin:0 0 12px;">🔗 5 הקישורים העצמאיים לשליחה (וואטסאפ / QR ללוח)</h2>
      <div class="portal-links-grid">
        ${portals.map((p) => {
          const url = window.HubModals.buildAbsoluteUrl(`portal=${encodeURIComponent(p.id)}`);
          const count = state.shares.filter((s) => Array.isArray(s.portals) && s.portals.includes(p.id)).length;
          return `
            <div class="portal-link-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <strong style="font-size:1rem;color:var(--navy-900);">${p.emoji} ${esc(p.name)}</strong>
                <span class="badge badge-gold">${count} פריטים</span>
              </div>
              <div style="font-size:0.82rem;color:var(--ink-500);">${esc(p.subtitle)}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto;">
                <a class="btn btn-secondary btn-sm" href="${esc(url)}" target="_blank" rel="noopener">👁 פתח תצוגה</a>
                <button class="btn btn-primary btn-sm" data-portal-qr="${p.id}">QR + וואטסאפ</button>
                <button class="btn btn-ghost btn-sm" data-portal-copy="${p.id}">📋 העתק</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <h2 style="font-size:1.05rem;color:var(--navy-900);margin:24px 0 12px;">📋 כל הפריטים שמשותפים כעת (${state.shares.length})</h2>
      ${state.shares.length === 0 ? `
        <div class="empty-state">
          <h3>עדיין לא שיתפת פריטים</h3>
          <p>לחץ על כפתור "📢 שתף" ליד כל קובץ, דף קשר, חדר בריחה או משחק — ובחר לאיזה קהל הוא יופיע.</p>
        </div>
      ` : `
        <div class="files-grid">
          ${state.shares.map((sh) => {
            const pNames = (sh.portals || []).map((pid) => {
              const p = window.HUB_CONFIG.PORTALS[pid];
              return p ? `${p.emoji} ${p.shortName}` : pid;
            });
            const directUrl = window.HubModals.buildAbsoluteUrl(`item=${encodeURIComponent(sh.id)}`);
            return `
              <article class="file-card ${sh.pinned ? 'is-pinned' : ''}">
                <div class="file-card-head">
                  <div class="file-badges">
                    <span class="badge badge-gold">${esc(sh.badge || 'משותף')}</span>
                    ${sh.pinned ? '<span class="badge badge-shared">📌 מוצמד</span>' : ''}
                    ${sh.expiresAt ? `<span class="badge badge-archive">עד ${esc(sh.expiresAt)}</span>` : ''}
                  </div>
                </div>
                <h3 class="file-title">${esc(sh.title)}</h3>
                ${sh.note ? `<div style="font-size:0.83rem;color:var(--ink-700);background:var(--cream-50);padding:8px 10px;border-radius:8px;">${esc(sh.note)}</div>` : ''}
                <div class="file-meta">
                  <span>קהלים: ${pNames.map(esc).join(' • ')}</span>
                </div>
                <div class="file-actions">
                  <button class="btn btn-primary btn-sm" data-share-qr="${sh.id}">📱 קישור ישיר + QR</button>
                  <button class="btn btn-secondary btn-sm" data-share-edit="${sh.id}">✏ ערוך</button>
                  <button class="btn btn-danger btn-sm" data-share-del="${sh.id}">🗑 הסר</button>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `}
    `;
  }

  function pushCurrentView(replaceDrawer = false) {
    const snap = {
      nav: state.activeNav,
      subcat: state.activeSubcat,
      typeFilter: state.activeTypeFilter,
      search: state.searchQuery
    };
    if (replaceDrawer && history.state && history.state.overlay === 'drawer') {
      try { history.replaceState(Object.assign({ hub: true }, snap), ''); } catch (e) {}
      return;
    }
    if (window.AppController && window.AppController.pushView) {
      window.AppController.pushView(snap);
    }
  }

  function setSidebarOpen(open) {
    if (open === state.sidebarOpen) return;
    state.sidebarOpen = open;
    if (open) {
      if (window.AppController && window.AppController.pushOverlay) {
        window.AppController.pushOverlay('drawer');
      }
    } else {
      if (window.AppController && window.AppController.popOverlaySilently) {
        window.AppController.popOverlaySilently('drawer');
      }
    }
    renderWorkspace();
  }

  // ==================== חיבור אירועים ====================
  function bindWorkspaceEvents() {
    const root = getRoot();

    // ניווט בסרגל הצד ובסרגל המובייל התחתון
    root.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.onclick = () => {
        const wasDrawer = state.sidebarOpen;
        state.activeNav = btn.dataset.nav;
        state.activeSubcat = 'all';
        state.activeTypeFilter = 'all';
        state.searchQuery = '';
        state.visibleLimit = 60;
        state.sidebarOpen = false;
        pushCurrentView(wasDrawer);
        renderWorkspace();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
    });

    root.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.onclick = () => {
        state.activeNav = btn.dataset.jump;
        state.activeSubcat = 'all';
        state.activeTypeFilter = 'all';
        state.searchQuery = '';
        state.visibleLimit = 60;
        pushCurrentView(false);
        renderWorkspace();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
    });

    // תפריט מובייל
    const mobBtn = document.getElementById('btn-mobile-menu');
    const overlay = document.getElementById('sidebar-overlay');
    if (mobBtn) mobBtn.onclick = () => setSidebarOpen(!state.sidebarOpen);
    if (overlay) overlay.onclick = () => setSidebarOpen(false);

    // חיפוש חכם
    const searchInput = document.getElementById('global-search-input');
    if (searchInput) {
      let timer;
      searchInput.oninput = (e) => {
        const val = e.target.value;
        clearTimeout(timer);
        timer = setTimeout(() => {
          const hadSearch = !!state.searchQuery.trim();
          state.searchQuery = val;
          state.visibleLimit = 60;
          if (!hadSearch && val.trim()) {
            pushCurrentView(false);
          } else if (hadSearch && val.trim() && history.state && history.state.hub) {
            try {
              history.replaceState(Object.assign({}, history.state, { search: val }), '');
            } catch (err) {}
          }
          renderWorkspace();
          const inp = document.getElementById('global-search-input');
          if (inp) { inp.focus(); inp.setSelectionRange(val.length, val.length); }
        }, 160);
      };
    }
    const doClearSearch = () => {
      state.searchQuery = '';
      pushCurrentView(false);
      renderWorkspace();
    };
    const clearSearch = document.getElementById('btn-clear-search');
    if (clearSearch) clearSearch.onclick = doClearSearch;
    const clearSearch2 = document.getElementById('btn-clear-search-2');
    if (clearSearch2) clearSearch2.onclick = doClearSearch;

    // בורר שנים
    const yearSel = document.getElementById('year-selector');
    if (yearSel) {
      yearSel.onchange = (e) => {
        state.activeSubcat = 'all';
        loadYearCatalog(e.target.value, false);
      };
    }

    // בורר פרשה בדשבורד
    const parashaPicker = document.getElementById('parasha-picker');
    if (parashaPicker) {
      parashaPicker.onchange = (e) => {
        state.selectedParasha = e.target.value || null;
        renderWorkspace();
      };
    }

    // כפתור הצגת כל משחקי ה-HTML
    const seeAllHtml = document.getElementById('btn-see-all-html');
    if (seeAllHtml) {
      seeAllHtml.onclick = () => {
        state.activeNav = 'grade-d';
        state.activeTypeFilter = 'html';
        state.activeSubcat = 'all';
        pushCurrentView(false);
        renderWorkspace();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
    }

    // כפתור הצגת כל הקבצים האחרונים לפי תאריך (כלל הקטגוריות)
    const seeAllRecent = document.getElementById('btn-see-all-recent');
    if (seeAllRecent) {
      seeAllRecent.onclick = () => {
        state.activeNav = 'recent';
        state.activeSubcat = 'all';
        state.activeTypeFilter = 'all';
        state.visibleLimit = 60;
        pushCurrentView(false);
        renderWorkspace();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
    }

    // רענון מדרייב
    const refBtn = document.getElementById('btn-refresh-drive');
    if (refBtn) refBtn.onclick = () => loadYearCatalog(state.yearId, true);

    // מצב כיתה (הקרנה ללוח חכם)
    const toggleClassroom = () => {
      state.classroomMode = !state.classroomMode;
      document.body.classList.toggle('classroom-mode', state.classroomMode);
      if (state.classroomMode && (state.activeNav === 'security' || state.activeNav === 'shares')) {
        state.activeNav = 'dashboard';
      }
      renderWorkspace();
      window.HubModals.showToast(state.classroomMode ? 'מצב הקרנה לכיתה הופעל — קבצים רגישים מוסתרים' : 'חזרת למצב מורה מלא');
    };
    const clsBtn = document.getElementById('btn-classroom-mode');
    if (clsBtn) clsBtn.onclick = toggleClassroom;
    const sbClsBtn = document.getElementById('btn-sidebar-classroom');
    if (sbClsBtn) sbClsBtn.onclick = () => { setSidebarOpen(false); toggleClassroom(); };
    const exitCls = document.getElementById('btn-exit-classroom');
    if (exitCls) exitCls.onclick = toggleClassroom;

    // סל הדפסה
    const cartBtn = document.getElementById('btn-print-cart');
    if (cartBtn) {
      cartBtn.onclick = () => {
        const items = state.cards.filter((c) => state.cartIds.has(c.id));
        window.HubModals.openPrintCartDrawer({
          cartItems: items,
          onRemove: (id) => { state.cartIds.delete(id); renderWorkspace(); },
          onClear: () => { state.cartIds.clear(); renderWorkspace(); }
        });
      };
    }

    // הגדרות / ארכיון / נגישות / יציאה מהירה
    const openSettings = () => {
      if (state.sidebarOpen) {
        state.sidebarOpen = false;
        renderWorkspace();
      }
      window.HubModals.openSettingsModal({
        stats: state.stats,
        includeArchive: state.includeArchive,
        onToggleArchive: (checked) => {
          state.includeArchive = checked;
          reprocessCatalog();
          renderWorkspace();
        }
      });
    };
    const setBtn = document.getElementById('btn-open-settings');
    if (setBtn) setBtn.onclick = openSettings;
    const bannerSet = document.getElementById('btn-banner-setup');
    if (bannerSet) bannerSet.onclick = openSettings;
    const yearConn = document.getElementById('btn-connect-from-year');
    if (yearConn) yearConn.onclick = openSettings;
    const backTshpz = document.getElementById('btn-back-tshpz');
    if (backTshpz) backTshpz.onclick = () => loadYearCatalog(window.HUB_CONFIG.DEFAULT_YEAR_ID, false);

    const hideArch = document.getElementById('btn-hide-archive');
    if (hideArch) hideArch.onclick = () => { state.includeArchive = false; reprocessCatalog(); renderWorkspace(); };

    const a11yBtn = document.getElementById('btn-a11y');
    if (a11yBtn) a11yBtn.onclick = () => window.AppController.toggleA11yPopover();

    const logoutBtn = document.getElementById('btn-quick-logout');
    if (logoutBtn) {
      logoutBtn.onclick = async () => {
        await window.HubAPI.logout();
        state.authenticated = false;
        state.classroomMode = false;
        renderLoginScreen();
        window.HubModals.showToast('האתר ננעל בהצלחה!', 'success');
      };
    }

    // תתי-קטגוריות, סינון סוג ומיון
    root.querySelectorAll('[data-subcat]').forEach((b) => {
      b.onclick = () => {
        state.activeSubcat = b.dataset.subcat;
        state.visibleLimit = 60;
        pushCurrentView(false);
        renderWorkspace();
      };
    });
    root.querySelectorAll('[data-type-filter]').forEach((b) => {
      b.onclick = () => {
        state.activeTypeFilter = b.dataset.typeFilter;
        state.visibleLimit = 60;
        pushCurrentView(false);
        renderWorkspace();
      };
    });
    const sortSel = document.getElementById('sort-select');
    if (sortSel) sortSel.onchange = (e) => { state.sortBy = e.target.value; renderWorkspace(); };
    const loadMore = document.getElementById('btn-load-more');
    if (loadMore) loadMore.onclick = () => { state.visibleLimit += 60; renderWorkspace(); };

    // פעולות על כרטיסיות קבצים
    root.querySelectorAll('[data-action]').forEach((btn) => {
      btn.onclick = async () => {
        const action = btn.dataset.action;
        const id = btn.dataset.id;
        const card = state.cards.find((c) => c.id === id);
        if (!card) return;

        if (action === 'view') {
          window.HubModals.openFileViewer({
            title: card.displayName,
            fileId: card.id,
            name: card.name,
            mimeType: card.mimeType,
            webViewLink: card.webViewLink,
            isTeacher: true
          });
        } else if (action === 'download') {
          window.HubModals.downloadFile({
            fileId: card.id,
            name: card.name,
            mimeType: card.mimeType,
            webViewLink: card.webViewLink
          });
        } else if (action === 'download-paired' && card.paired) {
          window.HubModals.downloadFile({
            fileId: card.paired.id,
            name: card.paired.name,
            mimeType: card.paired.mimeType,
            webViewLink: card.paired.webViewLink
          });
        } else if (action === 'pin') {
          if (state.pins.includes(card.id)) state.pins = state.pins.filter((x) => x !== card.id);
          else state.pins.unshift(card.id);
          renderWorkspace();
          await window.HubAPI.savePins(state.pins);
        } else if (action === 'cart') {
          if (state.cartIds.has(card.id)) {
            state.cartIds.delete(card.id);
            window.HubModals.showToast('הוסר מסל ההדפסה');
          } else {
            state.cartIds.add(card.id);
            window.HubModals.showToast('נוסף לסל ההדפסה 🖨', 'success');
          }
          renderWorkspace();
        } else if (action === 'share') {
          window.HubModals.openShareModal({
            card,
            onSaved: (updatedShares) => {
              state.shares = updatedShares;
              renderWorkspace();
            }
          });
        }
      };
    });

    // פעולות במסך ניהול שיתופים
    const newAnnBtn = document.getElementById('btn-new-announcement');
    if (newAnnBtn) {
      newAnnBtn.onclick = () => window.HubModals.openShareModal({
        onSaved: (updatedShares) => { state.shares = updatedShares; renderWorkspace(); }
      });
    }

    root.querySelectorAll('[data-portal-qr]').forEach((b) => {
      b.onclick = () => {
        const p = window.HUB_CONFIG.PORTALS[b.dataset.portalQr];
        if (!p) return;
        const url = window.HubModals.buildAbsoluteUrl(`portal=${encodeURIComponent(p.id)}`);
        const wa = `שלום לכולם! ${p.emoji}\nקישור ישיר ל-${p.headline}:\n${url}`;
        window.HubModals.openQRModal({ title: p.name, url, whatsappText: wa });
      };
    });
    root.querySelectorAll('[data-portal-copy]').forEach((b) => {
      b.onclick = () => {
        const url = window.HubModals.buildAbsoluteUrl(`portal=${encodeURIComponent(b.dataset.portalCopy)}`);
        window.HubModals.copyToClipboard(url, 'הקישור הועתק! מוכן להדבקה בוואטסאפ.');
      };
    });

    root.querySelectorAll('[data-share-qr]').forEach((b) => {
      b.onclick = () => {
        const sh = state.shares.find((x) => x.id === b.dataset.shareQr);
        if (!sh) return;
        const url = window.HubModals.buildAbsoluteUrl(`item=${encodeURIComponent(sh.id)}`);
        const wa = `שלום לכולם! 🌟\n*${sh.title}*${sh.note ? '\n' + sh.note : ''}\n\nלפתיחה ישירה:\n${url}`;
        window.HubModals.openQRModal({ title: sh.title, url, whatsappText: wa });
      };
    });
    root.querySelectorAll('[data-share-edit]').forEach((b) => {
      b.onclick = () => {
        const sh = state.shares.find((x) => x.id === b.dataset.shareEdit);
        if (!sh) return;
        window.HubModals.openShareModal({
          existingShare: sh,
          onSaved: (updatedShares) => { state.shares = updatedShares; renderWorkspace(); }
        });
      };
    });
    root.querySelectorAll('[data-share-del]').forEach((b) => {
      b.onclick = async () => {
        const id = b.dataset.shareDel;
        if (!confirm('להסיר פריט זה מהאזור הפתוח של התלמידים/הורים?')) return;
        const res = await window.HubAPI.deleteShare(id);
        if (res.ok) {
          state.shares = res.shares;
          renderWorkspace();
          window.HubModals.showToast('השיתוף הוסר בהצלחה');
        }
      };
    });

    // הפעלת כפתור PWA אם זמין
    if (window.AppController && window.AppController.syncInstallButton) {
      window.AppController.syncInstallButton();
    }
  }

  function isSidebarOpen() {
    return !!state.sidebarOpen;
  }

  function closeSidebarFromPop() {
    state.sidebarOpen = false;
    renderWorkspace();
  }

  function isOnCleanDashboard() {
    return !!(
      state.authenticated &&
      state.activeNav === 'dashboard' &&
      !state.searchQuery.trim() &&
      !state.sidebarOpen
    );
  }

  function restoreHistoryState(hState) {
    if (!state.authenticated) return;
    state.activeNav = hState.nav || 'dashboard';
    state.activeSubcat = hState.subcat || 'all';
    state.activeTypeFilter = hState.typeFilter || 'all';
    state.searchQuery = hState.search || '';
    state.visibleLimit = 60;
    state.sidebarOpen = false;
    renderWorkspace();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return {
    init,
    isSidebarOpen,
    closeSidebarFromPop,
    isOnCleanDashboard,
    restoreHistoryState
  };
})();
