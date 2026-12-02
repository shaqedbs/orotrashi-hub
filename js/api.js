/**
 * שכבת תקשורת מאובטחת (Production) מול Google Apps Script
 * - אפס מידע פרטי או סיסמאות בדפדפן
 * - כל האימות, סנכרון הדרייב, הגשת הקבצים והפורטלים הפתוחים מגיעים בזמן אמת מהשרת האישי
 */
window.HubAPI = (function () {
  const LS_SCRIPT_URL = 'orotrashi_script_url';
  const LS_TOKEN = 'orotrashi_auth_token';
  const SS_TOKEN = 'orotrashi_session_token';

  function getScriptUrl() {
    const fromConfig = (window.HUB_CONFIG && window.HUB_CONFIG.APPS_SCRIPT_URL || '').trim();
    if (fromConfig) return fromConfig;
    try {
      return (localStorage.getItem(LS_SCRIPT_URL) || '').trim();
    } catch (e) {
      return '';
    }
  }

  function setScriptUrl(url) {
    try {
      const clean = String(url || '').trim();
      if (clean) localStorage.setItem(LS_SCRIPT_URL, clean);
      else localStorage.removeItem(LS_SCRIPT_URL);
    } catch (e) {}
  }

  function isLiveMode() {
    return !!getScriptUrl();
  }

  function getToken() {
    try {
      return sessionStorage.getItem(SS_TOKEN) || localStorage.getItem(LS_TOKEN) || '';
    } catch (e) {
      return '';
    }
  }

  function setToken(token, rememberMe) {
    try {
      sessionStorage.removeItem(SS_TOKEN);
      localStorage.removeItem(LS_TOKEN);
      if (!token) return;
      if (rememberMe) localStorage.setItem(LS_TOKEN, token);
      else sessionStorage.setItem(SS_TOKEN, token);
    } catch (e) {}
  }

  function clearToken() {
    try {
      sessionStorage.removeItem(SS_TOKEN);
      localStorage.removeItem(LS_TOKEN);
    } catch (e) {}
  }

  async function callAppsScript(payload) {
    const url = getScriptUrl();
    if (!url) {
      return { ok: false, error: 'יש לחבר תחילה את כתובת Google Apps Script דרך כפתור ההגדרות (⚙).' };
    }
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      body: JSON.stringify(payload)
    });
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      throw new Error('תגובת שרת לא תקינה מ-Apps Script. ודאו שהסקריפט פרוס כ-Web App עם גישה ל-Anyone.');
    }
    if (data && data.unauthorized) {
      clearToken();
    }
    return data;
  }

  async function login(password, rememberMe) {
    const res = await callAppsScript({ action: 'login', password, rememberMe });
    if (res && res.ok && res.token) {
      setToken(res.token, rememberMe);
    }
    return res;
  }

  async function logout() {
    const token = getToken();
    clearToken();
    if (isLiveMode() && token) {
      try { await callAppsScript({ action: 'logout', token }); } catch (e) {}
    }
    return { ok: true };
  }

  async function verifySession() {
    const token = getToken();
    if (!token || !isLiveMode()) return false;
    try {
      const res = await callAppsScript({ action: 'verifySession', token });
      return !!(res && res.ok);
    } catch (e) {
      return false;
    }
  }

  async function changePassword(currentPassword, newPassword) {
    return callAppsScript({ action: 'changePassword', token: getToken(), currentPassword, newPassword });
  }

  async function getCatalog(yearId, forceRefresh = false) {
    return callAppsScript({
      action: 'getCatalog',
      token: getToken(),
      yearId: yearId || (window.HUB_CONFIG && window.HUB_CONFIG.DEFAULT_YEAR_ID) || '',
      forceRefresh
    });
  }

  async function getTeacherFile(fileId, mode = 'download') {
    return callAppsScript({ action: 'getFile', token: getToken(), fileId, mode });
  }

  async function saveShare(share) {
    return callAppsScript({ action: 'saveShare', token: getToken(), share });
  }

  async function deleteShare(shareId) {
    return callAppsScript({ action: 'deleteShare', token: getToken(), shareId });
  }

  async function savePins(pins) {
    return callAppsScript({ action: 'savePins', token: getToken(), pins });
  }

  async function getPortal(portalId) {
    return callAppsScript({ action: 'getPortal', portal: portalId });
  }

  async function getSharedItem(shareId) {
    return callAppsScript({ action: 'getSharedItem', shareId });
  }

  async function getPublicFile(shareId, variant = 'primary', mode = 'download') {
    return callAppsScript({ action: 'getPublicFile', shareId, variant, mode });
  }

  function base64ToBlob(base64, mimeType) {
    const bin = atob(base64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || 'file';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }

  return {
    getScriptUrl,
    setScriptUrl,
    isLiveMode,
    getToken,
    clearToken,
    login,
    logout,
    verifySession,
    changePassword,
    getCatalog,
    getTeacherFile,
    saveShare,
    deleteShare,
    savePins,
    getPortal,
    getSharedItem,
    getPublicFile,
    base64ToBlob,
    triggerBlobDownload
  };
})();
