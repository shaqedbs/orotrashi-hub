/**
 * הגדרות האתר — מרכז ההוראה והניהול | בית ספר אורות רש"י
 *
 * לאחר פריסת Google Apps Script, הדביקו כאן את כתובת ה-Web App
 * (מתחילה ב-https://script.google.com/macros/s/ ומסתיימת ב-/exec)
 */
window.HUB_CONFIG = {
  // כתובת ה-Apps Script Web App המחוברת לסנכרון החי מהדרייב:
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbziw_2pCsj-L3aIpKxjN7gAR7YRF9P6FsugvSpLceuBsf10Qiw1SeknR2gt1x7tm9V0/exec',

  // פרטי מיתוג
  SITE_TITLE: 'מרכז ההוראה והניהול',
  SITE_SUBTITLE: 'בית ספר אורות רש"י • הרב שקד בן סימון',
  DEFAULT_YEAR_ID: '',
  DEFAULT_YEAR_LABEL: 'תשפ"ז',

  // 5 הקהלים המבודדים (לכל קהל קישור עצמאי ללא מסך משותף!)
  PORTALS: {
    'd-students': {
      id: 'd-students',
      name: 'תלמידי כיתה ד׳ בנים',
      shortName: 'תלמידי ד׳',
      headline: 'פינת הלמידה והמשחקים — כיתה ד׳ בנים',
      subtitle: 'חדרי בריחה, משחקים על הפרשה, משימות ואתגרים • הרב שקד',
      theme: 'student',
      accent: '#0EA5E9',
      emoji: '🚀',
      allowCheckmarks: true
    },
    'd-parents': {
      id: 'd-parents',
      name: 'הורי כיתה ד׳ בנים',
      shortName: 'הורי ד׳',
      headline: 'עדכונים ודפי קשר — הורי כיתה ד׳ בנים',
      subtitle: 'בית ספר אורות רש"י • המחנך הרב שקד בן סימון',
      theme: 'parent',
      accent: '#0F766E',
      emoji: '📋',
      allowCheckmarks: false
    },
    'b-students': {
      id: 'b-students',
      name: 'תלמידי כיתה ב׳ בנים',
      shortName: 'תלמידי ב׳',
      headline: 'הרפתקאות התורה והמשחקים — כיתה ב׳ בנים',
      subtitle: 'משחקים על הפרשה, חידונים ופעילויות כיף • הרב שקד',
      theme: 'student-young',
      accent: '#F59E0B',
      emoji: '🌟',
      allowCheckmarks: true
    },
    'b-parents': {
      id: 'b-parents',
      name: 'הורי כיתה ב׳ בנים',
      shortName: 'הורי ב׳',
      headline: 'סיכומי פרשה ועדכוני תורה — הורי כיתה ב׳ בנים',
      subtitle: 'בית ספר אורות רש"י • הרב שקד בן סימון',
      theme: 'parent',
      accent: '#15803D',
      emoji: '🌿',
      allowCheckmarks: false
    },
    'school': {
      id: 'school',
      name: 'כלל בית הספר — אורות רש"י',
      shortName: 'כלל ביה"ס',
      headline: 'פרויקטים ופעילויות — בית ספר אורות רש"י',
      subtitle: 'ל"ט מלאכות שבת, מסע בעקבות התורה ופעילויות בית ספריות',
      theme: 'school',
      accent: '#1D4ED8',
      emoji: '✨',
      allowCheckmarks: true
    }
  }
};
