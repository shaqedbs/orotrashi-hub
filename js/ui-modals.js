/**
 * מודלים, מציג קבצים, מפעיל משחקי HTML, שיתוף לקהלים, מחולל QR/וואטסאפ, סל הדפסה והגדרות
 */
window.HubModals = (function () {
  let activeBlobUrls = [];
  let modalOpen = false;
  let exitModalOpen = false;
  let currentModalPushedOverlay = false;

  function isModalOpen() {
    return modalOpen;
  }

  function isExitModalOpen() {
    return exitModalOpen;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  function cleanupBlobs() {
    activeBlobUrls.forEach((u) => { try { URL.revokeObjectURL(u); } catch (e) {} });
    activeBlobUrls = [];
  }

  function closeModal(fromPopState = false) {
    const shouldPop = !fromPopState && currentModalPushedOverlay;
    modalOpen = false;
    exitModalOpen = false;
    currentModalPushedOverlay = false;
    cleanupBlobs();
    const existing = document.getElementById('hub-modal-root');
    if (existing) existing.innerHTML = '';
    document.body.style.overflow = '';
    if (shouldPop && window.AppController && window.AppController.popOverlaySilently) {
      window.AppController.popOverlaySilently('modal');
    }
  }

  function openModal(html, opts = {}) {
    const wasPushed = currentModalPushedOverlay;
    // סוגרים תוכן קודם בלי למשוך היסטוריה אם מחליפים מודל אחד באחר
    cleanupBlobs();
    let root = document.getElementById('hub-modal-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'hub-modal-root';
      document.body.appendChild(root);
    }
    const sizeClass = opts.fullscreen ? 'modal-fullscreen' : (opts.wide ? 'modal-wide' : '');
    root.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-box ${sizeClass}" role="dialog" aria-modal="true">
          ${html}
        </div>
      </div>
    `;
    modalOpen = true;
    exitModalOpen = !!opts.isExitConfirm;
    document.body.style.overflow = 'hidden';

    if (!opts.skipOverlayHistory && !wasPushed && window.AppController && window.AppController.pushOverlay) {
      window.AppController.pushOverlay('modal');
      currentModalPushedOverlay = true;
    } else if (opts.skipOverlayHistory) {
      currentModalPushedOverlay = false;
    }

    const bd = document.getElementById('modal-backdrop');
    bd.addEventListener('click', (e) => {
      if (e.target === bd) closeModal(false);
    });
    return root;
  }

  function openExitConfirmModal({ onStay, onExit }) {
    openModal(`
      <div class="modal-header">
        <h3>יציאה מהאפליקציה</h3>
        <button class="btn btn-sm btn-secondary" id="exit-x-btn">✕</button>
      </div>
      <div class="modal-body" style="text-align:center;padding:24px 20px;">
        <div style="font-size:2.4rem;margin-bottom:10px;">👋</div>
        <h4 style="margin:0 0 8px;font-size:1.12rem;color:var(--navy-900);">לצאת ממרכז ההוראה?</h4>
        <p style="margin:0 0 22px;color:var(--ink-500);font-size:0.92rem;">
          האם ברצונך לצאת מהאפליקציה או להישאר במסך הראשי?
        </p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <button class="btn btn-primary btn-lg" id="exit-stay-btn" style="flex:1 1 150px;">הישאר באפליקציה</button>
          <button class="btn btn-danger btn-lg" id="exit-leave-btn" style="flex:1 1 150px;">כן, צא מהאפליקציה</button>
        </div>
      </div>
    `, { skipOverlayHistory: true, isExitConfirm: true });

    const stay = () => {
      closeModal(true);
      if (onStay) onStay();
    };
    document.getElementById('exit-x-btn').onclick = stay;
    document.getElementById('exit-stay-btn').onclick = stay;
    document.getElementById('exit-leave-btn').onclick = () => {
      closeModal(true);
      if (onExit) onExit();
    };
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalOpen) closeModal(false);
  });

  function buildAbsoluteUrl(query) {
    const base = window.location.origin + window.location.pathname;
    return query ? `${base}?${query}` : base;
  }

  function buildWhatsAppUrl(text) {
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  async function copyToClipboard(text, okMsg = 'הקישור הועתק!') {
    try {
      await navigator.clipboard.writeText(text);
      showToast(okMsg, 'success');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast(okMsg, 'success');
    }
  }

  // ==================== הורדת קובץ ישירה (גם בלי התחברות לגוגל!) ====================
  async function downloadFile({ fileId, name, mimeType, shareId, variant, webViewLink }) {
    showToast(`מכין הורדה: ${name || 'קובץ'}...`);
    try {
      const res = shareId
        ? await window.HubAPI.getPublicFile(shareId, variant || 'primary', 'download')
        : await window.HubAPI.getTeacherFile(fileId, 'download');

      if (!res || !res.ok) {
        showToast(res && res.error ? res.error : 'שגיאה בהורדת הקובץ', 'error');
        return;
      }

      if (res.demo) {
        // מצב תצוגה מקדימה: פתיחת קישור הורדה ישיר מדרייב
        window.open(res.downloadUrl || webViewLink, '_blank', 'noopener');
        showToast('במצב תצוגה מקדימה ההורדה נפתחת דרך Google Drive. לאחר חיבור Apps Script הקובץ יירד ישירות ללא התחברות!', 'info');
        return;
      }

      if (res.tooLargeForProxy) {
        window.open(res.downloadUrl || res.webViewLink, '_blank', 'noopener');
        showToast('הקובץ גדול מ-22MB ולכן נפתח להורדה ישירה מדרייב.', 'info');
        return;
      }

      if (res.kind === 'html' && res.html) {
        const blob = new Blob([res.html], { type: 'text/html;charset=utf-8' });
        window.HubAPI.triggerBlobDownload(blob, res.name || name || 'app.html');
        showToast('הקובץ ירד בהצלחה!', 'success');
        return;
      }

      if (res.base64) {
        const blob = window.HubAPI.base64ToBlob(res.base64, res.mimeType || mimeType);
        window.HubAPI.triggerBlobDownload(blob, res.name || name);
        showToast('הקובץ ירד למחשב בהצלחה!', 'success');
        return;
      }

      window.open(res.webViewLink || webViewLink, '_blank', 'noopener');
    } catch (err) {
      showToast('שגיאה בהורדה: ' + err.message, 'error');
    }
  }

  // ==================== מציג קבצים ומפעיל משחקי HTML במסך מלא ====================
  async function openFileViewer({ title, fileId, name, mimeType, shareId, variant, webViewLink, isTeacher }) {
    const ti = window.CatalogProcessor.getFileTypeInfo(mimeType, name);
    const isInteractive = ti.interactive;

    openModal(`
      <div class="modal-header">
        <h3>${escapeHtml(title || name)}</h3>
        <div class="modal-header-actions" id="viewer-header-actions">
          <button class="btn btn-sm btn-secondary" id="viewer-close-btn">✕ סגור</button>
        </div>
      </div>
      <div class="modal-body no-pad" id="viewer-stage" style="align-items:center;justify-content:center;color:#fff;">
        <div style="text-align:center;padding:40px;">
          <div class="spinner" style="border-top-color:#D9AC4A;margin-bottom:14px;"></div>
          <div>טוען את ${isInteractive ? 'המשחק / האפליקציה' : 'הקובץ'} ישירות מהדרייב...</div>
        </div>
      </div>
    `, { fullscreen: true });

    document.getElementById('viewer-close-btn').onclick = closeModal;
    const stage = document.getElementById('viewer-stage');
    const hdrActions = document.getElementById('viewer-header-actions');

    const addHeaderBtn = (label, cls, onClick) => {
      const b = document.createElement('button');
      b.className = `btn btn-sm ${cls}`;
      b.textContent = label;
      b.onclick = onClick;
      hdrActions.insertBefore(b, document.getElementById('viewer-close-btn'));
    };

    try {
      let mode = 'download';
      if (isInteractive) mode = 'html';
      else if (ti.type === 'gsheet') mode = 'sheetPreview';
      else if (ti.type === 'gdoc' || ti.type === 'gslide' || ti.type === 'pdf') mode = 'pdf';

      const res = shareId
        ? await window.HubAPI.getPublicFile(shareId, variant || 'primary', mode)
        : await window.HubAPI.getTeacherFile(fileId, mode);

      if (!res || !res.ok) {
        stage.innerHTML = `<div style="padding:32px;text-align:center;color:#fff;max-width:480px;">
          <h3>לא ניתן היה לטעון את הקובץ</h3>
          <p style="opacity:0.8;">${escapeHtml(res && res.error || 'שגיאה לא צפויה')}</p>
        </div>`;
        return;
      }

      // מצב תצוגה מקדימה לפני חיבור Apps Script: הטמעת Google Drive Preview
      if (res.demo) {
        const previewId = fileId;
        const drivePreviewUrl = previewId ? `https://drive.google.com/file/d/${previewId}/preview` : (webViewLink || '');
        if (isTeacher && webViewLink) {
          addHeaderBtn('פתח בדרייב', 'btn-gold', () => window.open(webViewLink, '_blank', 'noopener'));
        }
        addHeaderBtn('הורד קובץ', 'btn-secondary', () => downloadFile({ fileId, name, mimeType, shareId, variant, webViewLink }));

        stage.style.background = '#F8FAFC';
        stage.innerHTML = `
          <div style="width:100%;padding:10px 16px;background:#FBF4E2;color:#142230;border-bottom:1px solid #E5CA83;font-size:0.86rem;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <span><strong>מצב תצוגה מקדימה:</strong> ${isInteractive ? 'לאחר חיבור Google Apps Script, משחקי ואפליקציות ה-HTML יופעלו כאן באופן מלא ואינטראקטיבי גם ללא כניסה לדרייב!' : 'כעת מוצגת תצוגה מקדימה מדרייב. לאחר חיבור Apps Script הצפייה וההורדה יעבדו מכל מחשב ללא התחברות לגוגל.'}</span>
            ${isTeacher ? '<button class="btn btn-sm btn-primary" id="open-setup-from-viewer">חבר עכשיו את הדרייב</button>' : ''}
          </div>
          ${drivePreviewUrl ? `<iframe class="viewer-frame" src="${escapeHtml(drivePreviewUrl)}" allow="autoplay; fullscreen"></iframe>` : ''}
        `;
        const setupBtn = document.getElementById('open-setup-from-viewer');
        if (setupBtn) setupBtn.onclick = () => { closeModal(); openSettingsModal(); };
        return;
      }

      // === מצב חי אמיתי מ-Google Apps Script ===
      addHeaderBtn('⬇ הורדה', 'btn-gold', () => downloadFile({ fileId, name, mimeType, shareId, variant, webViewLink }));
      if (isTeacher && (res.webViewLink || webViewLink)) {
        addHeaderBtn('ערוך בגוגל', 'btn-secondary', () => window.open(res.webViewLink || webViewLink, '_blank', 'noopener'));
      }

      if (res.tooLargeForProxy) {
        stage.style.background = '#FAF8F4';
        stage.style.color = '#142230';
        stage.innerHTML = `
          <div style="padding:36px;text-align:center;max-width:520px;">
            <h3>קובץ גדול (${window.CatalogProcessor.formatSize(res.size)})</h3>
            <p>קובץ זה גדול מ-22MB ולכן פתיחתו מתבצעת ישירות דרך Google Drive.</p>
            <a class="btn btn-primary btn-lg" href="${escapeHtml(res.downloadUrl || res.webViewLink)}" target="_blank" rel="noopener">פתח / הורד את הקובץ</a>
          </div>`;
        return;
      }

      // 1. הפעלת HTML אינטראקטיבי (חדרי בריחה, משחקי פרשה, חידונים, אפליקציות ניהול)
      if (res.kind === 'html' && res.html) {
        const blob = new Blob([res.html], { type: 'text/html;charset=utf-8' });
        const blobUrl = URL.createObjectURL(blob);
        activeBlobUrls.push(blobUrl);

        addHeaderBtn('↗ פתח בכרטיסייה מלאה', 'btn-secondary', () => {
          const tabBlob = new Blob([res.html], { type: 'text/html;charset=utf-8' });
          window.open(URL.createObjectURL(tabBlob), '_blank');
        });

        stage.innerHTML = `<iframe class="viewer-frame" id="interactive-iframe" sandbox="allow-scripts allow-forms allow-same-origin allow-modals allow-popups allow-downloads"></iframe>`;
        const iframe = document.getElementById('interactive-iframe');
        iframe.src = blobUrl;
        return;
      }

      // 2. תצוגת Google Sheets (טבלאות אינטראקטיביות נקיות)
      if (res.kind === 'sheet' && Array.isArray(res.sheets)) {
        stage.style.background = '#FFFFFF';
        stage.style.color = '#142230';
        const sheets = res.sheets;
        let activeTab = 0;

        const renderSheet = () => {
          const sh = sheets[activeTab] || { name: '', rows: [] };
          const rowsHtml = (sh.rows || []).map((row) =>
            `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
          ).join('');
          stage.innerHTML = `
            <div class="sheet-viewer-wrap">
              <div class="sheet-tabs">
                ${sheets.map((s, idx) => `<button class="chip ${idx === activeTab ? 'active' : ''}" data-tab="${idx}">${escapeHtml(s.name)} (${s.totalRows})</button>`).join('')}
              </div>
              ${rowsHtml ? `<table class="sheet-table">${rowsHtml}</table>` : '<p>גיליון ריק</p>'}
            </div>`;
          stage.querySelectorAll('[data-tab]').forEach((btn) => {
            btn.onclick = () => { activeTab = Number(btn.dataset.tab); renderSheet(); };
          });
        };
        renderSheet();
        return;
      }

      // 3. קבצים בינאריים (PDF, תמונות, Word DOCX, וידאו, מצגות)
      if (res.base64) {
        const blob = window.HubAPI.base64ToBlob(res.base64, res.mimeType || mimeType);
        const blobUrl = URL.createObjectURL(blob);
        activeBlobUrls.push(blobUrl);

        if ((res.mimeType || '').includes('pdf')) {
          addHeaderBtn('🖨 הדפסה', 'btn-secondary', () => {
            const w = window.open(blobUrl, '_blank');
            if (w) setTimeout(() => { try { w.print(); } catch (e) {} }, 700);
          });
          stage.innerHTML = `<iframe class="viewer-frame" src="${blobUrl}"></iframe>`;
          return;
        }

        if ((res.mimeType || '').startsWith('image/')) {
          addHeaderBtn('🖨 הדפסה', 'btn-secondary', () => window.print());
          stage.style.background = '#111827';
          stage.innerHTML = `<div style="padding:20px;overflow:auto;width:100%;height:100%;display:flex;align-items:center;justify-content:center;">
            <img src="${blobUrl}" alt="${escapeHtml(title || name)}" style="max-width:100%;max-height:82vh;border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,0.4);background:#fff;"/>
          </div>`;
          return;
        }

        if ((res.mimeType || '').startsWith('video/')) {
          stage.innerHTML = `<video controls autoplay style="max-width:100%;max-height:82vh;margin:auto;"><source src="${blobUrl}" type="${escapeHtml(res.mimeType)}"></video>`;
          return;
        }

        // תצוגה מקדימה מובנית לקבצי Word (.docx) בעזרת mammoth.js
        if ((res.name || name || '').toLowerCase().endsWith('.docx') && window.mammoth) {
          addHeaderBtn('🖨 הדפסה', 'btn-secondary', () => window.print());
          const arrayBuffer = await blob.arrayBuffer();
          const result = await window.mammoth.convertToHtml({ arrayBuffer });
          stage.style.background = '#EFECE4';
          stage.style.color = '#111827';
          stage.style.overflow = 'auto';
          stage.style.alignItems = 'stretch';
          stage.style.justifyContent = 'flex-start';
          stage.innerHTML = `<div class="docx-viewer">${result.value || '<p>המסמך ריק או מכיל תמונות בלבד — מומלץ להוריד ב-Word.</p>'}</div>`;
          return;
        }

        // שאר הפורמטים (.doc, .pptx, .xlsx, .apk) — הורדה מיידית נוחה
        stage.style.background = '#FAF8F4';
        stage.style.color = '#142230';
        stage.innerHTML = `
          <div style="padding:40px;text-align:center;max-width:480px;">
            <div style="font-size:3rem;margin-bottom:10px;">📄</div>
            <h3 style="margin:0 0 8px;">${escapeHtml(res.name || name)}</h3>
            <p style="color:#5B7086;margin-bottom:20px;">קובץ זה מוכן להורדה מיידית למחשב שבו אתה עובד (ללא צורך בכניסה לגוגל).</p>
            <button class="btn btn-primary btn-lg" id="direct-dl-now">⬇ הורד עכשיו למחשב</button>
          </div>`;
        document.getElementById('direct-dl-now').onclick = () => window.HubAPI.triggerBlobDownload(blob, res.name || name);
      }
    } catch (err) {
      stage.innerHTML = `<div style="padding:32px;text-align:center;color:#fff;">שגיאה בטעינה: ${escapeHtml(err.message)}</div>`;
    }
  }

  // ==================== מודל QR Code + שליחה לוואטסאפ ====================
  function openQRModal({ title, url, whatsappText }) {
    let isBig = false;
    const render = () => {
      const qrSize = isBig ? 380 : 230;
      const svg = window.QRCodeSVG.renderSVG(url, { size: qrSize, fg: '#102A43', bg: '#FFFFFF' });
      openModal(`
        <div class="modal-header">
          <h3>קישור וקוד QR — ${escapeHtml(title)}</h3>
          <div class="modal-header-actions">
            <button class="btn btn-sm btn-gold" id="qr-toggle-big">${isBig ? 'הקטן תצוגה' : '📺 הגדל ללוח החכם'}</button>
            <button class="btn btn-sm btn-secondary" id="qr-close">✕</button>
          </div>
        </div>
        <div class="modal-body">
          <div class="qr-stage">
            <div style="font-weight:700;font-size:${isBig ? '1.35rem' : '1.05rem'};color:var(--navy-900);">${escapeHtml(title)}</div>
            <div class="qr-box">${svg}</div>
            <div style="font-size:0.86rem;color:var(--ink-500);">סרקו במצלמת הטלפון לכניסה ישירה ללא סיסמה</div>
            <div class="qr-url-box">${escapeHtml(url)}</div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;width:100%;">
              <button class="btn btn-primary" id="qr-copy-link">📋 העתק קישור</button>
              <a class="btn btn-whatsapp" href="${escapeHtml(buildWhatsAppUrl(whatsappText || (title + '\n' + url)))}" target="_blank" rel="noopener">💬 שלח לוואטסאפ</a>
              <button class="btn btn-secondary" id="qr-copy-wa">העתק הודעת וואטסאפ</button>
            </div>
          </div>
        </div>
      `, { fullscreen: isBig });

      document.getElementById('qr-close').onclick = closeModal;
      document.getElementById('qr-toggle-big').onclick = () => { isBig = !isBig; render(); };
      document.getElementById('qr-copy-link').onclick = () => copyToClipboard(url, 'הקישור הועתק!');
      document.getElementById('qr-copy-wa').onclick = () => copyToClipboard(whatsappText || `${title}\n${url}`, 'הודעת הוואטסאפ הועתקה!');
    };
    render();
  }

  // ==================== מודל שיתוף פריט לקהלי תלמידים והורים ====================
  function openShareModal({ card, existingShare, onSaved }) {
    const portals = Object.values(window.HUB_CONFIG.PORTALS);
    const isNewStandalone = !card && !existingShare;
    const init = existingShare || {
      id: '',
      title: card ? card.displayName : '',
      note: '',
      badge: card && card.typeInfo.interactive ? 'משחק / חדר בריחה' : (card && card.path.includes('דף קשר') ? 'דף קשר' : 'חומר לימוד'),
      portals: card && card.categoryId === 'grade-b' ? ['b-students'] : (card && card.categoryId === 'school-projects' ? ['school'] : ['d-students']),
      pinned: false,
      expiresAt: '',
      kind: card ? 'file' : 'note',
      fileId: card ? card.id : '',
      fileName: card ? card.name : '',
      mimeType: card ? card.mimeType : '',
      pairedFileId: card && card.paired ? card.paired.id : '',
      pairedFileName: card && card.paired ? card.paired.name : '',
      pairedMimeType: card && card.paired ? card.paired.mimeType : '',
      externalUrl: ''
    };

    const badgePresets = ['דף קשר', 'משחק פרשה', 'חדר בריחה', 'משימה לבית', 'הכנה למבחן', 'דף עבודה', 'הודעה להורים', 'פרויקט בית ספרי'];

    openModal(`
      <div class="modal-header">
        <h3>${existingShare ? 'עריכת שיתוף לקהל' : (isNewStandalone ? 'פרסום הודעה או קישור לאזור פתוח' : 'שיתוף לאזור תלמידים / הורים')}</h3>
        <button class="btn btn-sm btn-secondary" id="share-close">✕</button>
      </div>
      <div class="modal-body">
        <form id="share-form">
          <div class="form-field">
            <label>כותרת שיראו התלמידים / ההורים</label>
            <input class="input" id="sh-title" required value="${escapeHtml(init.title)}" placeholder="לדוגמה: דף קשר לפרשת וישב או חדר בריחה פרשת דברים"/>
          </div>

          <div class="form-field">
            <label>לאילו קהלים לשתף? (כל קהל מקבל אזור נפרד לחלוטין)</label>
            <div class="audience-check-grid">
              ${portals.map((p) => `
                <label class="audience-pill-check">
                  <input type="checkbox" name="portals" value="${p.id}" ${init.portals.includes(p.id) ? 'checked' : ''}/>
                  <span>${p.emoji} ${escapeHtml(p.name)}</span>
                </label>
              `).join('')}
            </div>
          </div>

          ${isNewStandalone ? `
            <div class="form-field">
              <label>קישור חיצוני (אופציונלי — למשל Wordwall, יוטיוב, טופס גוגל)</label>
              <input class="input" id="sh-url" type="url" dir="ltr" value="${escapeHtml(init.externalUrl || '')}" placeholder="https://..."/>
            </div>
          ` : ''}

          <div class="form-grid-2">
            <div class="form-field">
              <label>תגית / סוג הפריט</label>
              <select class="select" id="sh-badge">
                ${badgePresets.map((b) => `<option value="${b}" ${init.badge === b ? 'selected' : ''}>${b}</option>`).join('')}
              </select>
            </div>
            <div class="form-field">
              <label>תאריך הסרה אוטומטי (אופציונלי)</label>
              <input class="input" id="sh-expires" type="date" value="${escapeHtml(init.expiresAt || '')}"/>
            </div>
          </div>

          <div class="form-field">
            <label>הערה או הנחיה קצרה מהרב שקד (אופציונלי)</label>
            <textarea class="textarea" id="sh-note" placeholder="למשל: משימה לשבת — סיימו את חדר הבריחה עד יום ראשון!">${escapeHtml(init.note || '')}</textarea>
          </div>

          <div class="checkbox-row">
            <label>
              <input type="checkbox" id="sh-pinned" ${init.pinned ? 'checked' : ''}/>
              <span>📌 הצמד לראש הדף של הקהל</span>
            </label>
          </div>

          <div id="sh-error" class="login-error hidden"></div>

          <div class="modal-footer" style="margin:0 -20px -20px;">
            <button type="button" class="btn btn-secondary" id="share-cancel">ביטול</button>
            <button type="submit" class="btn btn-primary" id="share-submit">✨ פרסם לאזור הפתוח</button>
          </div>
        </form>
      </div>
    `);

    document.getElementById('share-close').onclick = closeModal;
    document.getElementById('share-cancel').onclick = closeModal;

    document.getElementById('share-form').onsubmit = async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('sh-error');
      const selectedPortals = Array.from(document.querySelectorAll('input[name="portals"]:checked')).map((el) => el.value);
      if (selectedPortals.length === 0) {
        errBox.textContent = 'יש לבחור לפחות קהל יעד אחד.';
        errBox.classList.remove('hidden');
        return;
      }

      const extInput = document.getElementById('sh-url');
      const extUrl = extInput ? extInput.value.trim() : (init.externalUrl || '');
      const payload = Object.assign({}, init, {
        title: document.getElementById('sh-title').value.trim(),
        portals: selectedPortals,
        badge: document.getElementById('sh-badge').value,
        expiresAt: document.getElementById('sh-expires').value,
        note: document.getElementById('sh-note').value.trim(),
        pinned: document.getElementById('sh-pinned').checked,
        kind: init.fileId ? 'file' : (extUrl ? 'link' : 'note'),
        externalUrl: extUrl
      });

      const submitBtn = document.getElementById('share-submit');
      submitBtn.disabled = true;
      submitBtn.textContent = 'שומר...';
      try {
        const res = await window.HubAPI.saveShare(payload);
        if (!res.ok) {
          errBox.textContent = res.error || 'שגיאה בשמירה';
          errBox.classList.remove('hidden');
          submitBtn.disabled = false;
          submitBtn.textContent = '✨ פרסם לאזור הפתוח';
          return;
        }
        showToast('הפריט פורסם בהצלחה לאזור הפתוח!', 'success');
        if (onSaved) onSaved(res.shares, res.share);
        const directUrl = buildAbsoluteUrl(`item=${encodeURIComponent(res.share.id)}`);
        const waMsg = `שלום לכולם! 🌟\n*${res.share.title}*${res.share.note ? '\n' + res.share.note : ''}\n\nלפתיחה ישירה:\n${directUrl}`;
        openQRModal({ title: res.share.title, url: directUrl, whatsappText: waMsg });
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
        submitBtn.disabled = false;
        submitBtn.textContent = '✨ פרסם לאזור הפתוח';
      }
    };
  }

  // ==================== מגירת סל הדפסה מהיר ====================
  function openPrintCartDrawer({ cartItems, onRemove, onClear }) {
    let root = document.getElementById('hub-modal-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'hub-modal-root';
      document.body.appendChild(root);
    }

    if (!currentModalPushedOverlay && window.AppController && window.AppController.pushOverlay) {
      window.AppController.pushOverlay('modal');
      currentModalPushedOverlay = true;
    }
    modalOpen = true;
    exitModalOpen = false;
    document.body.style.overflow = 'hidden';

    const render = () => {
      root.innerHTML = `
        <div class="drawer-backdrop" id="cart-backdrop">
          <div class="drawer-panel" role="dialog" aria-modal="true">
            <div class="modal-header">
              <h3>🖨 סל הדפסה והכנה לשיעור (${cartItems.length})</h3>
              <button class="btn btn-sm btn-secondary" id="cart-close">✕</button>
            </div>
            <div class="modal-body">
              ${cartItems.length === 0 ? `
                <div class="empty-state">
                  <div style="font-size:2.2rem;">🖨️</div>
                  <h3>סל ההדפסה ריק</h3>
                  <p>לחצו על כפתור ההדפסה (🖨) בכל דף עבודה, מבדק או דף קשר כדי לאסוף כאן את כל הקבצים לשיעור היום.</p>
                </div>
              ` : cartItems.map((c) => `
                <div class="cart-item-row">
                  <div style="min-width:0;">
                    <div style="font-weight:700;font-size:0.9rem;">${escapeHtml(c.displayName)}</div>
                    <div style="font-size:0.76rem;color:var(--ink-500);">${escapeHtml(c.typeInfo.short)} • ${escapeHtml(c.subcategory)}</div>
                  </div>
                  <div style="display:flex;gap:4px;flex-shrink:0;">
                    <button class="btn btn-sm btn-secondary" data-view-id="${c.id}">צפה</button>
                    <button class="btn btn-sm btn-danger" data-rem-id="${c.id}">✕</button>
                  </div>
                </div>
              `).join('')}
            </div>
            ${cartItems.length > 0 ? `
              <div class="modal-footer" style="justify-content:space-between;">
                <button class="btn btn-danger btn-sm" id="cart-clear-all">נקה סל</button>
                <button class="btn btn-primary" id="cart-dl-all">⬇ הורד הכל למחשב (${cartItems.length})</button>
              </div>
            ` : ''}
          </div>
        </div>
      `;

      document.getElementById('cart-backdrop').onclick = (e) => {
        if (e.target.id === 'cart-backdrop') closeModal();
      };
      document.getElementById('cart-close').onclick = closeModal;
      root.querySelectorAll('[data-rem-id]').forEach((b) => {
        b.onclick = () => {
          const id = b.dataset.remId;
          onRemove(id);
          const idx = cartItems.findIndex((x) => x.id === id);
          if (idx >= 0) cartItems.splice(idx, 1);
          render();
        };
      });
      root.querySelectorAll('[data-view-id]').forEach((b) => {
        b.onclick = () => {
          const card = cartItems.find((x) => x.id === b.dataset.viewId);
          if (card) openFileViewer({ title: card.displayName, fileId: card.id, name: card.name, mimeType: card.mimeType, webViewLink: card.webViewLink, isTeacher: true });
        };
      });
      const clearBtn = document.getElementById('cart-clear-all');
      if (clearBtn) clearBtn.onclick = () => { onClear(); closeModal(); };
      const dlAllBtn = document.getElementById('cart-dl-all');
      if (dlAllBtn) dlAllBtn.onclick = async () => {
        dlAllBtn.disabled = true;
        for (let i = 0; i < cartItems.length; i++) {
          const c = cartItems[i];
          dlAllBtn.textContent = `מוריד ${i + 1} מתוך ${cartItems.length}...`;
          await downloadFile({ fileId: c.id, name: c.name, mimeType: c.mimeType, webViewLink: c.webViewLink });
          await new Promise((r) => setTimeout(r, 450));
        }
        showToast('כל הקבצים בסל ירדו בהצלחה!', 'success');
        dlAllBtn.disabled = false;
        dlAllBtn.textContent = `⬇ הורד הכל למחשב (${cartItems.length})`;
      };
    };
    render();
  }

  // ==================== חלון הגדרות, חיבור Apps Script, סיסמה ומתג ארכיון ====================
  function openSettingsModal(opts = {}) {
    const currentUrl = window.HubAPI.getScriptUrl();
    const isLive = window.HubAPI.isLiveMode();
    const stats = opts.stats || {};
    const includeArchive = !!opts.includeArchive;

    openModal(`
      <div class="modal-header">
        <h3>⚙ הגדרות אתר, סנכרון דרייב ואבטחה</h3>
        <button class="btn btn-sm btn-secondary" id="set-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="section-block" style="margin-bottom:22px;padding-bottom:18px;border-bottom:1px solid var(--border);">
          <h4 style="margin:0 0 8px;color:var(--navy-900);">☁ חיבור לסנכרון חי עם Google Drive (Apps Script)</h4>
          <p style="font-size:0.85rem;color:var(--ink-500);margin:0 0 12px;">
            הסטטוס כעת: <strong>${isLive ? '🟢 מחובר לסנכרון חי מהדרייב' : '🟡 מצב תצוגה מקדימה (צילום תשפ"ז)'}</strong>.
            הדביקו כאן את כתובת ה-Web App שקיבלתם לאחר פריסת <code>apps-script/Code.gs</code>.
          </p>
          <div class="form-field">
            <label>כתובת Google Apps Script Web App</label>
            <input class="input" id="set-script-url" dir="ltr" value="${escapeHtml(currentUrl)}" placeholder="https://script.google.com/macros/s/AKfycb.../exec"/>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" id="set-save-url">שמור ובדוק חיבור</button>
            <button class="btn btn-gold btn-sm" id="set-download-config">📥 הורד קובץ config.js מוכן לאתר</button>
            ${currentUrl ? '<button class="btn btn-secondary btn-sm" id="set-clear-url">חזור למצב תצוגה מקדימה</button>' : ''}
          </div>
          <div id="set-url-status" style="margin-top:8px;font-size:0.84rem;"></div>
        </div>

        <div class="section-block" style="margin-bottom:22px;padding-bottom:18px;border-bottom:1px solid var(--border);">
          <h4 style="margin:0 0 8px;color:var(--navy-900);">🗂 מתג חירום — ארכיון וגרסאות קודמות</h4>
          <p style="font-size:0.84rem;color:var(--ink-500);margin:0 0 10px;">
            כברירת מחדל האתר מסנן אוטומטית <strong>${(stats.archiveCount || 0) + (stats.oldCount || 0) + (stats.supersededCount || 0) + (stats.technicalCount || 0)}</strong> קבצים ישנים/כפולים/ארכיון (${stats.archiveCount || 0} ארכיון, ${stats.oldCount || 0} מסומנים ישן, ${stats.supersededCount || 0} כפילויות קודמות, ${stats.technicalCount || 0} טכניים).
          </p>
          <label class="audience-pill-check" style="max-width:380px;">
            <input type="checkbox" id="set-toggle-archive" ${includeArchive ? 'checked' : ''}/>
            <span>הצג קבצי ארכיון, גרסאות קודמות וקבצים טכניים</span>
          </label>
        </div>

        <div class="section-block" style="margin-bottom:6px;">
          <h4 style="margin:0 0 8px;color:var(--navy-900);">🔐 החלפת סיסמת כניסה למורה</h4>
          <div class="form-grid-2">
            <div class="form-field">
              <label>סיסמה נוכחית</label>
              <input class="input" id="set-cur-pass" type="password" autocomplete="current-password"/>
            </div>
            <div class="form-field">
              <label>סיסמה חדשה (לפחות 4 תווים)</label>
              <input class="input" id="set-new-pass" type="password" autocomplete="new-password"/>
            </div>
          </div>
          <button class="btn btn-secondary btn-sm" id="set-change-pass">עדכן סיסמה</button>
          <div id="set-pass-status" style="margin-top:8px;font-size:0.84rem;"></div>
        </div>
      </div>
    `);

    document.getElementById('set-close').onclick = closeModal;

    document.getElementById('set-toggle-archive').onchange = (e) => {
      if (opts.onToggleArchive) opts.onToggleArchive(e.target.checked);
      showToast(e.target.checked ? 'מתג החירום הופעל: קבצי ארכיון וגרסאות קודמות מוצגים כעת' : 'חזר לתצוגה נקייה ללא ארכיון וכפילויות');
    };

    document.getElementById('set-save-url').onclick = async () => {
      const val = document.getElementById('set-script-url').value.trim();
      const st = document.getElementById('set-url-status');
      if (!val) {
        window.HubAPI.setScriptUrl('');
        st.innerHTML = '<span style="color:var(--warn);">החיבור אופס למצב תצוגה מקדימה. מרענן...</span>';
        setTimeout(() => window.location.reload(), 700);
        return;
      }
      st.innerHTML = 'בודק חיבור ל-Google Apps Script...';
      try {
        const res = await fetch(val + (val.includes('?') ? '&' : '?') + 'action=ping');
        const data = await res.json();
        if (data && data.ok) {
          window.HubAPI.setScriptUrl(val);
          window.HubAPI.clearToken();
          st.innerHTML = '<span style="color:var(--success);font-weight:700;">✔ החיבור הצליח! מעביר למסך התחברות לשרת החי...</span>';
          setTimeout(() => window.location.reload(), 900);
        } else {
          st.innerHTML = '<span style="color:var(--danger);">התקבלה תגובה לא צפויה מהכתובת. ודאו שהיא מסתיימת ב-/exec.</span>';
        }
      } catch (err) {
        st.innerHTML = `<span style="color:var(--danger);">שגיאה בחיבור: ${escapeHtml(err.message)}. ודאו שבהגדרת Web App נבחרה גישה ל-Anyone.</span>`;
      }
    };

    const dlCfgBtn = document.getElementById('set-download-config');
    if (dlCfgBtn) dlCfgBtn.onclick = () => {
      const val = document.getElementById('set-script-url').value.trim();
      if (!val) {
        showToast('אנא הדביקו קודם את כתובת Google Apps Script Web App למעלה', 'error');
        return;
      }
      const cfgCopy = Object.assign({}, window.HUB_CONFIG, { APPS_SCRIPT_URL: val });
      const content = 'window.HUB_CONFIG = ' + JSON.stringify(cfgCopy, null, 2) + ';\n';
      const blob = new Blob([content], { type: 'application/javascript;charset=utf-8' });
      window.HubAPI.triggerBlobDownload(blob, 'config.js');
      showToast('קובץ config.js הורד! החליפו איתו את js/config.js לפני ההעלאה לאתר.', 'success');
    };

    const clearBtn = document.getElementById('set-clear-url');
    if (clearBtn) clearBtn.onclick = () => {
      window.HubAPI.setScriptUrl('');
      window.HubAPI.clearToken();
      window.location.reload();
    };

    document.getElementById('set-change-pass').onclick = async () => {
      const cur = document.getElementById('set-cur-pass').value;
      const nw = document.getElementById('set-new-pass').value;
      const st = document.getElementById('set-pass-status');
      st.textContent = 'מעדכן...';
      const res = await window.HubAPI.changePassword(cur, nw);
      if (res.ok) {
        st.innerHTML = '<span style="color:var(--success);font-weight:700;">✔ הסיסמה עודכנה בהצלחה!</span>';
        document.getElementById('set-cur-pass').value = '';
        document.getElementById('set-new-pass').value = '';
      } else {
        st.innerHTML = `<span style="color:var(--danger);">${escapeHtml(res.error || 'שגיאה')}</span>`;
      }
    };
  }

  return {
    escapeHtml,
    showToast,
    isModalOpen,
    isExitModalOpen,
    closeModal,
    openModal,
    openExitConfirmModal,
    buildAbsoluteUrl,
    buildWhatsAppUrl,
    copyToClipboard,
    downloadFile,
    openFileViewer,
    openQRModal,
    openShareModal,
    openPrintCartDrawer,
    openSettingsModal
  };
})();
