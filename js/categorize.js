/**
 * מנוע סינון, איחוד כפילויות, צימוד Word+PDF וחלוקה לקטגוריות
 * פועל באופן זהה על הנתונים החיים מדרייב ועל מצב התצוגה המקדימה,
 * ומתאים אוטומטית גם לתיקיות של שנים קודמות ושנים עתידיות.
 */
window.CatalogProcessor = (function () {
  const CATEGORIES = [
    { id: 'dashboard', label: 'דשבורד ראשי', icon: 'home', color: '#1B3B6F' },
    { id: 'daily', label: 'כלים וניהול יומי', icon: 'toolbox', color: '#B4832C' },
    { id: 'grade-d', label: "כיתה ד׳ — חינוך והוראה", icon: 'book-open', color: '#1E40AF' },
    { id: 'grade-b', label: "כיתה ב׳ — תורה והלכה", icon: 'leaf', color: '#15803D' },
    { id: 'security', label: 'ביטחון ובטיחות', icon: 'shield', color: '#B91C1C', sensitive: true },
    { id: 'school-projects', label: "יוזמות בית ספריות (א׳–ו׳)", icon: 'sparkles', color: '#0E7490' },
    { id: 'other', label: 'קבצים ותיקיות נוספות', icon: 'folder', color: '#475569' }
  ];

  const ESCAPE_ROOM_TITLES = {
    '01_parashat_devarim': 'חדר בריחה 01 — פרשת דברים',
    '02_parashat_vaetchanan': 'חדר בריחה 02 — פרשת ואתחנן',
    '03_parashat_ekev': 'חדר בריחה 03 — פרשת עקב',
    '04_parashat_reeh': 'חדר בריחה 04 — פרשת ראה',
    '05_parashat_shoftim': 'חדר בריחה 05 — פרשת שופטים',
    '06_parashat_ki_tetze': 'חדר בריחה 06 — פרשת כי תצא',
    '07_parashat_ki_tavo': 'חדר בריחה 07 — פרשת כי תבוא',
    '08_parashat_nitzavim': 'חדר בריחה 08 — פרשת נצבים',
    '09_parashat_vayelech': 'חדר בריחה 09 — פרשת וילך',
    '10_parashat_haazinu': 'חדר בריחה 10 — פרשת האזינו',
    '11_parashat_vezot_habracha': 'חדר בריחה 11 — פרשת וזאת הברכה'
  };

  function getFileTypeInfo(mimeType, name) {
    const mt = String(mimeType || '').toLowerCase();
    const ext = (String(name || '').match(/\.([a-z0-9]{1,6})$/i) || ['', ''])[1].toLowerCase();

    if (mt.includes('html') || ext === 'html' || ext === 'htm') {
      return { type: 'html', label: 'אפליקציה / משחק', short: 'HTML', printable: false, interactive: true };
    }
    if (mt === 'application/pdf' || ext === 'pdf') {
      return { type: 'pdf', label: 'מסמך PDF', short: 'PDF', printable: true, interactive: false };
    }
    if (mt === 'application/vnd.google-apps.document') {
      return { type: 'gdoc', label: 'Google Docs', short: 'Docs', printable: true, interactive: false, isGoogle: true };
    }
    if (mt.includes('wordprocessingml') || mt === 'application/msword' || ext === 'docx' || ext === 'doc') {
      return { type: 'word', label: 'מסמך Word', short: 'Word', printable: true, interactive: false };
    }
    if (mt === 'application/vnd.google-apps.spreadsheet') {
      return { type: 'gsheet', label: 'Google Sheets', short: 'Sheets', printable: false, interactive: false, isGoogle: true };
    }
    if (mt.includes('spreadsheetml') || mt.includes('ms-excel') || ext === 'xlsx' || ext === 'xls') {
      return { type: 'excel', label: 'גיליון Excel', short: 'Excel', printable: false, interactive: false };
    }
    if (mt === 'application/vnd.google-apps.presentation') {
      return { type: 'gslide', label: 'Google Slides', short: 'Slides', printable: true, interactive: false, isGoogle: true };
    }
    if (mt.includes('presentationml') || ext === 'pptx' || ext === 'ppt') {
      return { type: 'slides', label: 'מצגת PowerPoint', short: 'מצגת', printable: true, interactive: false };
    }
    if (mt.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) {
      return { type: 'image', label: 'תמונה / ציור', short: 'תמונה', printable: true, interactive: false };
    }
    if (mt.startsWith('video/') || mt === 'application/vnd.google-apps.vid' || ['mp4', 'mpeg', 'mov', 'webm'].includes(ext)) {
      return { type: 'video', label: 'סרטון', short: 'וידאו', printable: false, interactive: false };
    }
    if (mt.includes('android.package-archive') || ext === 'apk') {
      return { type: 'apk', label: 'אפליקציית אנדרואיד', short: 'APK', printable: false, interactive: false };
    }
    return { type: 'other', label: 'קובץ', short: ext ? ext.toUpperCase() : 'קובץ', printable: false, interactive: false };
  }

  function classifyStatus(file) {
    const path = String(file.path || '');
    const name = String(file.name || '');
    const mt = String(file.mimeType || '');

    if (name.startsWith('~$') || name === '.megaignore') return 'temp';
    if (/(^|\/)(ארכיון|גרסאות קודמות|ארכיון גרסאות|ארכיון - גרסאות)/i.test(path)) return 'archive';
    if (/^\s*[\(\[]\s*(ישן|גרסה קודמת|טיוטה ישנה|טיוטה ריקה)/i.test(name)) return 'old_version';

    // קבצים טכניים / קוד ישן שמסתירים כברירת מחדל (ניתן לחשוף במתג חירום)
    if (
      path.includes('אתר לכיתה ד/') ||
      name === 'code_artifact.md' ||
      name === 'Code.gs' ||
      name === 'masa_beikvot_hatorah.html' ||
      name === 'סיסמה_למצב_מורה.txt' ||
      mt === 'application/vnd.google-apps.site' ||
      mt === 'text/css' ||
      mt === 'text/javascript' ||
      mt === 'application/javascript'
    ) {
      return 'technical';
    }
    return 'active';
  }

  function splitBaseExt(name) {
    const m = String(name || '').match(/^(.*?)(\.[a-zA-Z0-9]{1,6})?$/);
    return { base: (m ? m[1] : name).trim(), ext: (m && m[2] ? m[2] : '').toLowerCase() };
  }

  function normalizeDupKey(file) {
    const { base, ext } = splitBaseExt(file.name);
    let b = base
      .replace(/\s*\(\d+\)\s*$/g, '')
      .replace(/\s*-\s*עותק\s*\d*\s*$/g, '')
      .replace(/\s*\(מעודכן\)\s*$/g, '')
      .replace(/\s+מעודכנת\s*$/g, '')
      .trim();

    const ti = getFileTypeInfo(file.mimeType, file.name);
    let fmtBucket = ti.type;
    if (ti.type === 'word' || ti.type === 'gdoc') fmtBucket = 'doc';
    else if (ti.type === 'excel' || ti.type === 'gsheet') fmtBucket = 'sheet';
    else if (ti.type === 'slides' || ti.type === 'gslide') fmtBucket = 'slides';

    return `${file.parentId || ''}|${b.toLowerCase()}|${fmtBucket}`;
  }

  function beautifyDisplayName(file) {
    const path = String(file.path || '');
    const { base } = splitBaseExt(file.name);

    if (file.name.toLowerCase() === 'index.html') {
      if (path.includes('מסע בעקבות התורה')) return 'מסע בעקבות התורה — משחק אינטראקטיבי';
      if (path.includes('חדרי בריחה')) return 'מרכז חדרי הבריחה — חומש דברים';
      const parentFolder = path.split('/').slice(-2, -1)[0];
      return parentFolder ? `${parentFolder} (אפליקציה)` : 'אפליקציה אינטראקטיבית';
    }

    if (ESCAPE_ROOM_TITLES[base.toLowerCase()]) {
      return ESCAPE_ROOM_TITLES[base.toLowerCase()];
    }

    // ניקוי קווים תחתונים מיותרים וסיומות מספר עוקב בסוגריים
    let clean = base
      .replace(/_/g, ' ')
      .replace(/\s*\(\d+\)\s*$/g, '')
      .replace(/\s*-\s*עותק\s*\d*\s*$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (/^halaha1-2$/i.test(clean)) return 'ספר / חוברת הלכה — כיתות א׳–ב׳';
    if (/^halaha4$/i.test(clean)) return 'ספר / חוברת הלכה — כיתה ד׳';
    if (/^moked-shelach/i.test(clean)) return 'אישור ותוכנית טיולים — מוקד של״ח';

    return clean || file.name;
  }

  function isSensitiveItem(file, catId, subcat) {
    if (catId === 'security') return true;
    const text = `${file.path} ${file.name} ${subcat}`.toLowerCase();
    const sensitiveKeywords = [
      'השעיה', 'מבדק', 'מבחן', 'תשובון', 'ציונים', 'גביית כסף',
      'היגדים לתעודה', 'מעקב קשר אישי', 'יומן הודעות', 'יומן התנהגות',
      'יומן נוכחות', 'קלסר נוכחות', 'דיווח מורים מקצועיים', 'שמות תלמידים',
      'שמות תלמידי', 'סיסמה', 'טלפונים של מנהלים', 'תיק שטח', 'תיק צלח', 'תיק קליטה'
    ];
    return sensitiveKeywords.some((kw) => text.includes(kw));
  }

  function assignCategory(file) {
    const path = String(file.path || '');
    const parts = path.split('/');
    const top = parts.length > 1 ? parts[0] : '';
    const sub = parts.length > 2 ? parts[1] : '';
    const nameLower = String(file.name || '').toLowerCase();

    // 1. ביטחון ובטיחות
    if (top.includes('ביטחון') || top.includes('בטיחות')) {
      return { categoryId: 'security', subcategory: 'ביטחון ובטיחות בית ספרי' };
    }

    // 2. קבצים ראשיים בתיקיית השנה (כלי ניהול יומיים)
    if (!top) {
      if (nameLower.includes('מערך שיעור') && nameLower.includes('כיתה ו')) {
        return { categoryId: 'school-projects', subcategory: 'חומרים לשכבות נוספות' };
      }
      return { categoryId: 'daily', subcategory: 'אפליקציות וכלים מרכזיים' };
    }

    // 3. פרויקטים בית ספריים (א'-ו')
    if (top.includes('מלאכות שבת')) {
      return { categoryId: 'school-projects', subcategory: sub ? `ל"ט מלאכות שבת — ${sub}` : 'ל"ט מלאכות שבת — כללי ותסריטים' };
    }
    if (top.includes('מסע בעקבות התורה')) {
      return { categoryId: 'school-projects', subcategory: 'מסע בעקבות התורה' };
    }
    if (top.includes('חיבור נקודות')) {
      return { categoryId: 'school-projects', subcategory: 'דפי חיבור נקודות על פרשות השבוע' };
    }
    if (top.includes('מילוי מקום')) {
      return { categoryId: 'school-projects', subcategory: sub ? `מילוי מקום — ${sub}` : 'שיעורים למילוי מקום' };
    }

    // 4. כיתה ד'
    if (top.includes('כיתה ד') || /^כיתה\s*ד/i.test(top)) {
      if (sub) {
        if (sub.includes('סידור מקומות')) return { categoryId: 'grade-d', subcategory: 'ניהול כיתה והורים' };
        if (sub.includes('דף קשר') || sub.includes('לקראת שבת')) return { categoryId: 'grade-d', subcategory: 'דפי קשר ולקראת שבת' };
        if (sub.includes('חדרי בריחה') || sub.includes('משחקים')) return { categoryId: 'grade-d', subcategory: 'משחקים, חידונים וחדרי בריחה' };
        if (sub.includes('חוברות עבודה')) return { categoryId: 'grade-d', subcategory: 'תורה ונביא — חוברות עבודה' };
        if (sub.includes('הלכה') || sub.includes('בית תפארתנו')) return { categoryId: 'grade-d', subcategory: 'הלכה ובית תפארתנו' };
        if (sub.includes('מבדקים')) return { categoryId: 'grade-d', subcategory: 'מבדקים ומבחנים' };
        if (sub.includes('שיעור פרטני')) return { categoryId: 'grade-d', subcategory: 'שיעור פרטני ודיוק בקריאה' };
        if (sub.includes('ציורי תורה')) return { categoryId: 'grade-d', subcategory: 'ציורי תורה (חומש דברים)' };
        if (sub.includes('קישוטי קיר')) return { categoryId: 'grade-d', subcategory: 'קישוטי קיר לפי חודשים' };
        if (sub.includes('השעיה')) return { categoryId: 'grade-d', subcategory: 'דפי עבודה בזמן השעיה' };
        if (sub.includes('אתר לכיתה ד')) return { categoryId: 'grade-d', subcategory: 'קבצים טכניים וגיבוי אתר ישן' };
        return { categoryId: 'grade-d', subcategory: sub };
      }

      // סיווג חכם לקבצים שנמצאים ישירות בשורש תיקיית כיתה ד'
      if (/(חידון|חידות|משחק|אנדרואיד|apk)/i.test(nameLower)) {
        return { categoryId: 'grade-d', subcategory: 'משחקים, חידונים וחדרי בריחה' };
      }
      if (/(מבדק|מבחן)/i.test(nameLower)) {
        return { categoryId: 'grade-d', subcategory: 'מבדקים ומבחנים' };
      }
      if (/(דף קשר)/i.test(nameLower)) {
        return { categoryId: 'grade-d', subcategory: 'דפי קשר ולקראת שבת' };
      }
      if (/(הלכה|halaha|בית תפארתנו|ארבעת המינים|תפילה|שמונה עשרה|ראש השנה|אלול|סוכות)/i.test(nameLower)) {
        return { categoryId: 'grade-d', subcategory: 'הלכה ובית תפארתנו' };
      }
      if (/(חוברת|דפי חזרה|תשובות|תוכנית_שנתית|שמואל|בראשית|ואתחנן|חנכשנון|תשבץ|רחל אמנו)/i.test(nameLower)) {
        return { categoryId: 'grade-d', subcategory: 'תורה ונביא — חוברות עבודה' };
      }
      if (/(קיר |קישוט)/i.test(nameLower)) {
        return { categoryId: 'grade-d', subcategory: 'קישוטי קיר לפי חודשים' };
      }
      if (/(ניהול|נוכחות|התנהגות|נקודות|ניקוד|תורנויות|מערכת שעות|הורים|גביית|ציונים|שמות תלמיד|פתקי נחת|סימון)/i.test(nameLower)) {
        return { categoryId: 'grade-d', subcategory: 'ניהול כיתה והורים' };
      }
      return { categoryId: 'grade-d', subcategory: 'כישורי חיים, פתיחת שנה ושונות' };
    }

    // 5. כיתה ב'
    if (top.includes('כיתה ב') || /^כיתה\s*ב/i.test(top)) {
      if (sub) {
        if (sub.includes('דף קשר')) return { categoryId: 'grade-b', subcategory: 'דפי קשר וסיכומים' };
        if (sub.includes('משחקים')) return { categoryId: 'grade-b', subcategory: 'משחקים, חידונים ומצגות' };
        if (sub.includes('מבדקים')) return { categoryId: 'grade-b', subcategory: 'מבדקים ומעקב ציונים' };
        if (sub.includes('הלכה')) return { categoryId: 'grade-b', subcategory: 'הלכה' };
        if (sub.includes('השעיה')) return { categoryId: 'grade-b', subcategory: 'דפי עבודה בזמן השעיה' };
        return { categoryId: 'grade-b', subcategory: sub };
      }
      if (/(חידון|מצגת|משחק)/i.test(nameLower)) return { categoryId: 'grade-b', subcategory: 'משחקים, חידונים ומצגות' };
      if (/(מבדק|ציונים)/i.test(nameLower)) return { categoryId: 'grade-b', subcategory: 'מבדקים ומעקב ציונים' };
      if (/(דף קשר)/i.test(nameLower)) return { categoryId: 'grade-b', subcategory: 'דפי קשר וסיכומים' };
      if (/(הלכה|halaha)/i.test(nameLower)) return { categoryId: 'grade-b', subcategory: 'הלכה' };
      if (/(ניקוד|נקודות)/i.test(nameLower)) return { categoryId: 'grade-b', subcategory: 'ניקוד וניהול תלמידים' };
      return { categoryId: 'grade-b', subcategory: 'חוברות עבודה ודפי תורה (שמות)' };
    }

    // 6. תיקיות אחרות (שימושי לשנים קודמות או עתידיות עם שמות תיקיות שונים כמו כיתה א'/ג'/ה')
    return { categoryId: 'other', subcategory: top || 'כללי' };
  }

  /**
   * מעבד את כל רשימת הקבצים הגולמית מדרייב:
   * - מסנן ארכיון, ישן, זמני וטכני (אלא אם includeArchive = true)
   * - משאיר רק גרסה אחרונה מכל קבוצת כפילויות
   * - מאחד צמדי Word/Slides + PDF לכרטיסייה אחת חכמה
   */
  function processCatalog(rawFiles, options = {}) {
    const includeArchive = !!options.includeArchive;
    const stats = {
      rawTotal: rawFiles.length,
      archiveCount: 0,
      oldCount: 0,
      technicalCount: 0,
      supersededCount: 0,
      pairedCount: 0,
      activeCards: 0
    };

    const activeRaw = [];
    const archivedItems = [];

    for (const f of rawFiles) {
      const status = classifyStatus(f);
      if (status === 'temp') continue;
      if (status === 'archive') stats.archiveCount++;
      else if (status === 'old_version') stats.oldCount++;
      else if (status === 'technical') stats.technicalCount++;

      const enriched = Object.assign({}, f, { _status: status });
      if (status === 'active') activeRaw.push(enriched);
      else archivedItems.push(enriched);
    }

    // איחוד כפילויות וגרסאות קודמות באותה תיקייה (לפי תאריך עדכון אחרון)
    const dupGroups = new Map();
    for (const f of activeRaw) {
      const key = normalizeDupKey(f);
      if (!dupGroups.has(key)) dupGroups.set(key, []);
      dupGroups.get(key).push(f);
    }

    const dedupedActive = [];
    for (const group of dupGroups.values()) {
      group.sort((a, b) => {
        const tm = String(b.modifiedTime || '').localeCompare(String(a.modifiedTime || ''));
        if (tm !== 0) return tm;
        return String(b.createdTime || '').localeCompare(String(a.createdTime || ''));
      });
      dedupedActive.push(group[0]);
      for (let i = 1; i < group.length; i++) {
        stats.supersededCount++;
        archivedItems.push(Object.assign({}, group[i], { _status: 'superseded' }));
      }
    }

    // צימוד צמדי Word / PowerPoint + PDF באותה תיקייה עם אותו שם בסיס
    const pairMap = new Map();
    for (const f of dedupedActive) {
      const { base } = splitBaseExt(f.name);
      const cleanBase = base.replace(/\s*\(\d+\)\s*$/g, '').trim().toLowerCase();
      const key = `${f.parentId || ''}|${cleanBase}`;
      if (!pairMap.has(key)) pairMap.set(key, []);
      pairMap.get(key).push(f);
    }

    const cards = [];
    for (const group of pairMap.values()) {
      const pdfFile = group.find((g) => getFileTypeInfo(g.mimeType, g.name).type === 'pdf');
      const editableFile = group.find((g) => ['word', 'gdoc', 'slides', 'gslide'].includes(getFileTypeInfo(g.mimeType, g.name).type));

      if (group.length === 2 && pdfFile && editableFile) {
        stats.pairedCount++;
        // PDF הוא הראשי לצפייה והדפסה, Word/Slides הוא המשני לעריכה
        cards.push(buildCard(pdfFile, editableFile));
      } else {
        for (const f of group) {
          cards.push(buildCard(f, null));
        }
      }
    }

    stats.activeCards = cards.length;

    if (includeArchive) {
      for (const af of archivedItems) {
        cards.push(buildCard(af, null));
      }
    }

    return { cards, stats };
  }

  function buildCard(primaryFile, pairedFile) {
    const ti = getFileTypeInfo(primaryFile.mimeType, primaryFile.name);
    const pairedTi = pairedFile ? getFileTypeInfo(pairedFile.mimeType, pairedFile.name) : null;
    const { categoryId, subcategory } = assignCategory(primaryFile);
    const displayName = beautifyDisplayName(primaryFile);
    const sensitive = isSensitiveItem(primaryFile, categoryId, subcategory);
    const times = [
      primaryFile.modifiedTime,
      primaryFile.createdTime,
      pairedFile && pairedFile.modifiedTime,
      pairedFile && pairedFile.createdTime
    ].filter(Boolean).sort();
    const latestTime = times.length ? times[times.length - 1] : '';
    const latestMs = latestTime ? Date.parse(latestTime) : 0;
    const isRecent = !!(latestMs && (Date.now() - latestMs) <= 7 * 24 * 60 * 60 * 1000);

    const pathParts = primaryFile.path.split('/');
    const subFolderPath = pathParts.length > 1
      ? pathParts.slice(0, -1).join(' / ')
      : 'תיקייה ראשית';
    const folderLeaf = pathParts.length > 1 ? pathParts[pathParts.length - 2] : '';

    return {
      id: primaryFile.id,
      name: primaryFile.name,
      displayName,
      path: primaryFile.path,
      folderLabel: subFolderPath,
      folderLeaf,
      mimeType: primaryFile.mimeType,
      size: Number(primaryFile.size || 0),
      modifiedTime: latestTime,
      createdTime: primaryFile.createdTime || '',
      isRecent,
      webViewLink: primaryFile.webViewLink || `https://drive.google.com/file/d/${primaryFile.id}/view`,
      typeInfo: ti,
      categoryId,
      subcategory,
      sensitive,
      status: primaryFile._status || 'active',
      paired: pairedFile ? {
        id: pairedFile.id,
        name: pairedFile.name,
        mimeType: pairedFile.mimeType,
        size: Number(pairedFile.size || 0),
        modifiedTime: pairedFile.modifiedTime || '',
        webViewLink: pairedFile.webViewLink || `https://drive.google.com/file/d/${pairedFile.id}/view`,
        typeInfo: pairedTi
      } : null
    };
  }

  function formatSize(bytes) {
    if (!bytes || bytes <= 0) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function formatDateHe(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  return {
    CATEGORIES,
    processCatalog,
    getFileTypeInfo,
    formatSize,
    formatDateHe
  };
})();
