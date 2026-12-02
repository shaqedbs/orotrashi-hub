/**
 * אזורים פתוחים מבודדים לתלמידים ולהורים (ללא סיסמה!)
 * - לכל קהל קישור נפרד לחלוטין (?portal=d-students | d-parents | b-students | b-parents | school)
 * - אין שום מסך מעבר בין קהלים ואין שום גישה או קישור לאזור המורה!
 * - תומך גם בקישור ישיר לפריט בודד (?item=<shareId>)
 */
window.PortalUI = (function () {
  const esc = window.HubModals.escapeHtml;
  const LS_DONE_KEY = 'orotrashi_student_done_v1';

  function getDoneSet() {
    try {
      return new Set(JSON.parse(localStorage.getItem(LS_DONE_KEY) || '[]'));
    } catch (e) {
      return new Set();
    }
  }

  function toggleDone(shareId) {
    const set = getDoneSet();
    if (set.has(shareId)) set.delete(shareId);
    else set.add(shareId);
    try { localStorage.setItem(LS_DONE_KEY, JSON.stringify(Array.from(set))); } catch (e) {}
    return set;
  }

  function getRoot() {
    return document.getElementById('app-root');
  }

  async function renderPortal(portalId) {
    const portal = window.HUB_CONFIG.PORTALS[portalId];
    const root = getRoot();

    if (!portal) {
      root.innerHTML = `
        <main class="portal-page theme-school">
          <div class="single-item-shell">
            <div class="empty-state">
              <div style="font-size:2.4rem;">🔍</div>
              <h3>הקישור אינו תקין</h3>
              <p>אנא בדקו שקיבלתם את הקישור המדויק מהמורה.</p>
            </div>
          </div>
        </main>`;
      return;
    }

    document.title = `${portal.headline} | אורות רש"י`;
    root.innerHTML = `
      <div class="portal-page theme-${portal.theme}">
        <header class="portal-header">
          <div class="portal-header-inner">
            <div class="portal-title-wrap">
              <div class="portal-emoji-badge">${portal.emoji}</div>
              <div>
                <h1>${esc(portal.headline)}</h1>
                <p>${esc(portal.subtitle)}</p>
              </div>
            </div>
            <div class="portal-header-tools">
              <button class="portal-tool-btn hidden" id="btn-pwa-install">📲 התקן אפליקציה</button>
              <button class="portal-tool-btn" id="portal-a11y-btn" aria-label="נגישות">♿ נגישות</button>
            </div>
          </div>
        </header>
        <main class="portal-main" id="portal-content">
          <div class="empty-state">
            <div class="spinner" style="margin-bottom:12px;"></div>
            <div>טוען את התכנים עבורכם...</div>
          </div>
        </main>
        <footer class="portal-footer">
          בית ספר אורות רש"י • הרב שקד בן סימון • אזור ייעודי עבור ${esc(portal.name)}
        </footer>
      </div>
    `;

    document.getElementById('portal-a11y-btn').onclick = () => window.AppController.toggleA11yPopover();
    if (window.AppController && window.AppController.syncInstallButton) {
      window.AppController.syncInstallButton();
    }

    try {
      const res = await window.HubAPI.getPortal(portalId);
      if (!res || !res.ok) {
        document.getElementById('portal-content').innerHTML = `
          <div class="empty-state">
            <h3>לא ניתן לטעון את התכנים כרגע</h3>
            <p>${esc(res && res.error || 'אנא נסו לרענן את הדף.')}</p>
          </div>`;
        return;
      }
      renderPortalItems(portal, res.items || []);
    } catch (err) {
      document.getElementById('portal-content').innerHTML = `
        <div class="empty-state">
          <h3>שגיאת חיבור</h3>
          <p>${esc(err.message)}</p>
        </div>`;
    }
  }

  function renderPortalItems(portal, items) {
    const container = document.getElementById('portal-content');
    const doneSet = getDoneSet();
    const badges = Array.from(new Set(items.map((i) => i.badge).filter(Boolean)));
    let activeBadge = 'all';

    const draw = () => {
      const shown = activeBadge === 'all' ? items : items.filter((i) => i.badge === activeBadge);
      const doneCount = items.filter((i) => doneSet.has(i.id)).length;

      container.innerHTML = `
        ${portal.allowCheckmarks && items.length > 0 ? `
          <div class="student-stars-bar">
            <div style="font-weight:700;font-size:1.02rem;color:#92400E;">
              ⭐ ההתקדמות שלי: השלמתי <strong>${doneCount}</strong> מתוך <strong>${items.length}</strong> פעילויות!
            </div>
            <div style="font-size:1.25rem;letter-spacing:2px;">
              ${'⭐'.repeat(Math.min(doneCount, 10))}${doneCount === 0 ? '🎯 בואו נתחיל!' : ''}
            </div>
          </div>
        ` : ''}

        ${badges.length > 1 ? `
          <div class="chips-bar" style="margin-bottom:20px;">
            <button class="chip ${activeBadge === 'all' ? 'active' : ''}" data-pbadge="all">הכל (${items.length})</button>
            ${badges.map((b) => `<button class="chip ${activeBadge === b ? 'active' : ''}" data-pbadge="${esc(b)}">${esc(b)}</button>`).join('')}
          </div>
        ` : ''}

        ${shown.length === 0 ? `
          <div class="empty-state">
            <div style="font-size:2.6rem;">${portal.emoji}</div>
            <h3>עדיין אין פעילויות או הודעות חדשות כאן</h3>
            <p>ברגע שהרב שקד ישתף דף קשר, משימה או משחק — הם יופיעו כאן אוטומטית!</p>
          </div>
        ` : `
          <div class="portal-grid">
            ${shown.map((item) => renderPortalCard(item, portal, doneSet.has(item.id))).join('')}
          </div>
        `}
      `;

      container.querySelectorAll('[data-pbadge]').forEach((b) => {
        b.onclick = () => { activeBadge = b.dataset.pbadge; draw(); };
      });
      bindPortalCardEvents(container, items, portal, () => {
        const fresh = getDoneSet();
        doneSet.clear();
        fresh.forEach((v) => doneSet.add(v));
        draw();
      });
    };

    draw();
  }

  function renderPortalCard(item, portal, isDone) {
    const ti = window.CatalogProcessor.getFileTypeInfo(item.mimeType, item.fileName);
    const isInteractive = item.hasFile && ti.interactive;

    let actionBtns = '';
    if (item.hasFile) {
      if (isInteractive) {
        actionBtns += `<button class="btn btn-play-fun" data-paction="view" data-id="${item.id}">▶ התחל לשחק עכשיו!</button>`;
      } else {
        actionBtns += `<button class="btn btn-primary" data-paction="view" data-id="${item.id}">👁 פתח לצפייה</button>`;
        actionBtns += `<button class="btn btn-secondary" data-paction="download" data-id="${item.id}">⬇ הורדה${ti.short ? ' (' + esc(ti.short) + ')' : ''}</button>`;
      }
      if (item.hasPairedFile) {
        const pti = window.CatalogProcessor.getFileTypeInfo(item.pairedMimeType, item.pairedFileName);
        actionBtns += `<button class="btn btn-secondary" data-paction="download-paired" data-id="${item.id}">⬇ הורדת ${esc(pti.short)}</button>`;
      }
    }
    if (item.externalUrl) {
      actionBtns += `<a class="btn btn-play-fun" href="${esc(item.externalUrl)}" target="_blank" rel="noopener">🔗 פתח קישור</a>`;
    }
    if (portal && portal.allowCheckmarks) {
      actionBtns += `<button class="btn ${isDone ? 'btn-whatsapp' : 'btn-secondary'}" data-paction="done" data-id="${item.id}">${isDone ? '✓ סיימתי! ⭐' : 'סמן כסיימתי'}</button>`;
    }

    return `
      <article class="portal-card ${item.pinned ? 'is-pinned' : ''} ${isDone ? 'is-done' : ''}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${item.badge ? `<span class="badge badge-gold">${esc(item.badge)}</span>` : ''}
            ${item.pinned ? '<span class="badge badge-shared">📌 חשוב השבוע</span>' : ''}
          </div>
          ${item.updatedAt ? `<span style="font-size:0.78rem;color:var(--ink-400);">${window.CatalogProcessor.formatDateHe(item.updatedAt)}</span>` : ''}
        </div>

        <h2>${esc(item.title)}</h2>
        ${item.note ? `<p class="portal-card-note">${esc(item.note)}</p>` : ''}

        <div class="portal-card-actions">
          ${actionBtns}
        </div>
      </article>
    `;
  }

  function bindPortalCardEvents(scopeEl, items, portal, onDoneChange) {
    scopeEl.querySelectorAll('[data-paction]').forEach((btn) => {
      btn.onclick = () => {
        const act = btn.dataset.paction;
        const item = items.find((x) => x.id === btn.dataset.id);
        if (!item) return;

        if (act === 'view') {
          window.HubModals.openFileViewer({
            title: item.title,
            fileId: item.fileId || '',
            name: item.fileName,
            mimeType: item.mimeType,
            shareId: item.id,
            variant: 'primary',
            isTeacher: false
          });
        } else if (act === 'download') {
          window.HubModals.downloadFile({
            fileId: item.fileId || '',
            name: item.fileName,
            mimeType: item.mimeType,
            shareId: item.id,
            variant: 'primary'
          });
        } else if (act === 'download-paired') {
          window.HubModals.downloadFile({
            fileId: item.pairedFileId || '',
            name: item.pairedFileName,
            mimeType: item.pairedMimeType,
            shareId: item.id,
            variant: 'secondary'
          });
        } else if (act === 'done') {
          toggleDone(item.id);
          if (onDoneChange) onDoneChange();
        }
      };
    });
  }

  // ==================== תצוגת קישור ישיר לפריט בודד (?item=...) ====================
  async function renderSingleItem(shareId) {
    const root = getRoot();
    root.innerHTML = `
      <div class="portal-page theme-school">
        <header class="portal-header">
          <div class="portal-header-inner">
            <div class="portal-title-wrap">
              <div class="portal-emoji-badge">✨</div>
              <div>
                <h1>בית ספר אורות רש"י</h1>
                <p>תוכן משותף מהרב שקד בן סימון</p>
              </div>
            </div>
            <div class="portal-header-tools">
              <button class="portal-tool-btn" id="single-a11y-btn">♿ נגישות</button>
            </div>
          </div>
        </header>
        <main class="portal-main">
          <div class="single-item-shell" id="single-item-box">
            <div class="empty-state">
              <div class="spinner" style="margin-bottom:12px;"></div>
              <div>טוען את הפריט...</div>
            </div>
          </div>
        </main>
      </div>
    `;
    document.getElementById('single-a11y-btn').onclick = () => window.AppController.toggleA11yPopover();

    try {
      const res = await window.HubAPI.getSharedItem(shareId);
      const box = document.getElementById('single-item-box');
      if (!res || !res.ok || !res.item) {
        box.innerHTML = `
          <div class="empty-state">
            <div style="font-size:2.4rem;">📭</div>
            <h3>הפריט אינו זמין</h3>
            <p>${esc(res && res.error || 'ייתכן שפג תוקף השיתוף או שהפריט הוסר.')}</p>
          </div>`;
        return;
      }
      const item = res.item;
      document.title = `${item.title} | אורות רש"י`;
      box.innerHTML = renderPortalCard(item, { allowCheckmarks: false }, false);
      bindPortalCardEvents(box, [item], null);
    } catch (err) {
      document.getElementById('single-item-box').innerHTML = `<div class="empty-state"><h3>שגיאה</h3><p>${esc(err.message)}</p></div>`;
    }
  }

  return { renderPortal, renderSingleItem };
})();
