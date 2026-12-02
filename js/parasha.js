/**
 * מחשבון פרשת השבוע מדויק ללוח ארץ ישראל (ללא תלות בשרת חיצוני)
 * כולל התאמה חכמה של שמות קבצים בעברית ובאנגלית לכל פרשה.
 */
window.ParashaEngine = (function () {
  const PARASHOT = [
    { name: 'בראשית', book: 'בראשית', aliases: ['בראשית', 'bereshit', 'bereishit'] },
    { name: 'נח', book: 'בראשית', aliases: ['נח', 'נוח', 'noach', 'noah'] },
    { name: 'לך לך', book: 'בראשית', aliases: ['לך לך', 'לך-לך', 'לך_לך', 'lech_lecha', 'lech lecha'] },
    { name: 'וירא', book: 'בראשית', aliases: ['וירא', 'vayera'] },
    { name: 'חיי שרה', book: 'בראשית', aliases: ['חיי שרה', 'חיי_שרה', 'chayei_sara', 'chayei sara'] },
    { name: 'תולדות', book: 'בראשית', aliases: ['תולדות', 'toldot'] },
    { name: 'ויצא', book: 'בראשית', aliases: ['ויצא', 'vayetze', 'vayeitzei'] },
    { name: 'וישלח', book: 'בראשית', aliases: ['וישלח', 'vayishlach'] },
    { name: 'וישב', book: 'בראשית', aliases: ['וישב', 'vayeshev'] },
    { name: 'מקץ', book: 'בראשית', aliases: ['מקץ', 'miketz'] },
    { name: 'ויגש', book: 'בראשית', aliases: ['ויגש', 'vayigash'] },
    { name: 'ויחי', book: 'בראשית', aliases: ['ויחי', 'vayechi'] },
    { name: 'שמות', book: 'שמות', aliases: ['שמות', 'shemot'] },
    { name: 'וארא', book: 'שמות', aliases: ['וארא', 'vaera'] },
    { name: 'בא', book: 'שמות', aliases: ['פרשת בא', 'פרשות בא', 'פרשות וארא בא', 'פרשת_בא', '_בא_', ' bo '] },
    { name: 'בשלח', book: 'שמות', aliases: ['בשלח', 'beshalach'] },
    { name: 'יתרו', book: 'שמות', aliases: ['יתרו', 'yitro'] },
    { name: 'משפטים', book: 'שמות', aliases: ['משפטים', 'mishpatim'] },
    { name: 'תרומה', book: 'שמות', aliases: ['תרומה', 'terumah', 'teruma'] },
    { name: 'תצוה', book: 'שמות', aliases: ['תצוה', 'תצווה', 'tetzaveh'] },
    { name: 'כי תשא', book: 'שמות', aliases: ['כי תשא', 'כי_תשא', 'ki_tisa', 'ki tisa'] },
    { name: 'ויקהל', book: 'שמות', aliases: ['ויקהל', 'vayakhel'] },
    { name: 'פקודי', book: 'שמות', aliases: ['פקודי', 'pekudei'] },
    { name: 'ויקרא', book: 'ויקרא', aliases: ['ויקרא', 'vayikra'] },
    { name: 'צו', book: 'ויקרא', aliases: ['פרשת צו', 'פרשת_צו', 'tzav'] },
    { name: 'שמיני', book: 'ויקרא', aliases: ['שמיני', 'shmini', 'shemini'] },
    { name: 'תזריע', book: 'ויקרא', aliases: ['תזריע', 'tazria'] },
    { name: 'מצורע', book: 'ויקרא', aliases: ['מצורע', 'מצרע', 'metzora'] },
    { name: 'אחרי מות', book: 'ויקרא', aliases: ['אחרי מות', 'אחרי_מות', 'acharei'] },
    { name: 'קדושים', book: 'ויקרא', aliases: ['קדושים', 'קדשים', 'kedoshim'] },
    { name: 'אמור', book: 'ויקרא', aliases: ['אמור', 'אמר', 'emor'] },
    { name: 'בהר', book: 'ויקרא', aliases: ['בהר', 'behar'] },
    { name: 'בחוקותי', book: 'ויקרא', aliases: ['בחוקותי', 'בחקתי', 'בחוקתי', 'bechukotai'] },
    { name: 'במדבר', book: 'במדבר', aliases: ['במדבר', 'bamidbar'] },
    { name: 'נשא', book: 'במדבר', aliases: ['נשא', 'נשו', 'naso'] },
    { name: 'בהעלותך', book: 'במדבר', aliases: ['בהעלותך', 'בהעלתך', 'behaalotcha'] },
    { name: 'שלח', book: 'במדבר', aliases: ['שלח לך', 'פרשת שלח', 'פרשת_שלח', 'shlach'] },
    { name: 'קרח', book: 'במדבר', aliases: ['קרח', 'קורח', 'korach'] },
    { name: 'חקת', book: 'במדבר', aliases: ['חקת', 'חוקת', 'chukat'] },
    { name: 'בלק', book: 'במדבר', aliases: ['בלק', 'balak'] },
    { name: 'פינחס', book: 'במדבר', aliases: ['פינחס', 'פנחס', 'pinchas'] },
    { name: 'מטות', book: 'במדבר', aliases: ['מטות', 'matot'] },
    { name: 'מסעי', book: 'במדבר', aliases: ['מסעי', 'masei', 'masai'] },
    { name: 'דברים', book: 'דברים', aliases: ['דברים', 'devarim'] },
    { name: 'ואתחנן', book: 'דברים', aliases: ['ואתחנן', 'vaetchanan'] },
    { name: 'עקב', book: 'דברים', aliases: ['עקב', 'ekev'] },
    { name: 'ראה', book: 'דברים', aliases: ['ראה', 'reeh'] },
    { name: 'שופטים', book: 'דברים', aliases: ['שופטים', 'שפטים', 'shoftim'] },
    { name: 'כי תצא', book: 'דברים', aliases: ['כי תצא', 'כי_תצא', 'ki_tetze', 'ki tetze'] },
    { name: 'כי תבוא', book: 'דברים', aliases: ['כי תבוא', 'כי תבא', 'כי_תבוא', 'ki_tavo', 'ki tavo'] },
    { name: 'נצבים', book: 'דברים', aliases: ['נצבים', 'ניצבים', 'nitzavim'] },
    { name: 'וילך', book: 'דברים', aliases: ['וילך', 'vayelech'] },
    { name: 'האזינו', book: 'דברים', aliases: ['האזינו', 'haazinu'] },
    { name: 'וזאת הברכה', book: 'דברים', aliases: ['וזאת הברכה', 'וזאת_הברכה', 'vezot_habracha', 'vezot'] }
  ];

  // עזרי לוח עברי (אלגוריתם גאוס / דרשוביץ-ריינגולד)
  function isHebrewLeap(y) {
    return ((7 * y + 1) % 19) < 7;
  }

  function elapsedDays(y) {
    const months = Math.floor((235 * y - 234) / 19);
    const parts = 12084 + 13753 * months;
    let days = months * 29 + Math.floor(parts / 25920);
    if ((3 * (days + 1)) % 7 < 3) days += 1;
    return days;
  }

  function newYearDelay(y) {
    const ny0 = elapsedDays(y - 1);
    const ny1 = elapsedDays(y);
    const ny2 = elapsedDays(y + 1);
    if (ny2 - ny1 === 356) return 2;
    if (ny1 - ny0 === 382) return 1;
    return 0;
  }

  // ממיר Date ל-RD (מספר ימים מאז 0001-01-01, כש-1970-01-01 = 719163)
  function dateToRD(date) {
    const utc = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    return Math.floor(utc / 86400000) + 719163;
  }

  function rdToDate(rd) {
    return new Date((rd - 719163) * 86400000);
  }

  function dow(rd) {
    // Sun=0 .. Sat=6 (719163 = Thu=4)
    return ((rd % 7) + 7) % 7;
  }

  function hebrewNewYearRD(y) {
    return -1373427 + elapsedDays(y) + newYearDelay(y);
  }

  function getHebrewYearForRD(rd) {
    let approx = Math.floor((rd + 1373427) / 365.2468) + 1;
    while (hebrewNewYearRD(approx + 1) <= rd) approx++;
    while (hebrewNewYearRD(approx) > rd) approx--;
    return approx;
  }

  function buildIsraelSchedule(y) {
    const rdRH = hebrewNewYearRD(y);
    const rdNextRH = hebrewNewYearRD(y + 1);
    const leap = isHebrewLeap(y);
    const rhDow = dow(rdRH);
    const nextRhDow = dow(rdNextRH);

    const schedule = [];

    // שבתות בין ראש השנה לשמחת תורה
    const shabbat1 = rdRH + ((6 - rhDow) % 7);
    const shabbatAfterRH = shabbat1 === rdRH ? rdRH + 7 : shabbat1; // שבת שובה
    const yomKippur = rdRH + 9;
    const sukkot1 = rdRH + 14;
    const simchatTorah = rdRH + 21;

    if (rhDow === 1 || rhDow === 2) {
      // ר"ה בשני או שלישי: שבת שובה = וילך, שבת בין יו"כ לסוכות = האזינו
      schedule.push({ rd: shabbatAfterRH, names: ['וילך'] });
      if (shabbatAfterRH + 7 < sukkot1) {
        schedule.push({ rd: shabbatAfterRH + 7, names: ['האזינו'] });
      }
    } else {
      // ר"ה בחמישי או שבת: שבת שובה = האזינו
      if (shabbatAfterRH !== yomKippur) {
        schedule.push({ rd: shabbatAfterRH, names: ['האזינו'] });
      }
    }
    schedule.push({ rd: simchatTorah, names: ['וזאת הברכה'] });

    // שבת ראשונה אחרי שמחת תורה = בראשית
    let firstShabbat = simchatTorah + ((6 - dow(simchatTorah)) % 7);
    if (firstShabbat === simchatTorah) firstShabbat += 7;

    const pesach1 = rdNextRH - 163;
    const shavuot1 = pesach1 + 50;

    const shabbatot = [];
    for (let cur = firstShabbat; cur < rdNextRH; cur += 7) {
      if ((cur >= pesach1 && cur <= pesach1 + 6) || cur === shavuot1) continue;
      shabbatot.push(cur);
    }

    const nitzavimCombined = (nextRhDow === 4 || nextRhDow === 6);
    const endIdx = nitzavimCombined ? 51 : 50; // עד וילך (51) או עד נצבים (50)
    const neededParashot = endIdx + 1; // 52 או 51
    let doublesNeeded = neededParashot - shabbatot.length;

    const combineAt = new Set();
    if (nitzavimCombined) {
      combineAt.add(50); // נצבים-וילך
      doublesNeeded--;
    }

    // בארץ ישראל חקת-בלק לעולם לא מחוברות; בשנה מעוברת רק מטות-מסעי יכולה להתחבר
    const candidatePairs = leap
      ? [41] // מטות-מסעי
      : [41, 26, 28, 31, 21]; // סדר קדימות בארץ ישראל: מטות-מסעי, תזריע-מצורע, אחרי-קדושים, בהר-בחקתי, ויקהל-פקודי

    for (const idx of candidatePairs) {
      if (doublesNeeded > 0) {
        combineAt.add(idx);
        doublesNeeded--;
      }
    }

    let pIdx = 0;
    for (const sRd of shabbatot) {
      if (pIdx > endIdx) break;
      if (combineAt.has(pIdx) && pIdx + 1 <= endIdx) {
        schedule.push({ rd: sRd, names: [PARASHOT[pIdx].name, PARASHOT[pIdx + 1].name] });
        pIdx += 2;
      } else {
        schedule.push({ rd: sRd, names: [PARASHOT[pIdx].name] });
        pIdx += 1;
      }
    }

    return schedule;
  }

  function getUpcomingParasha(date = new Date()) {
    const todayRD = dateToRD(date);
    const hYear = getHebrewYearForRD(todayRD);
    const sched = [
      ...buildIsraelSchedule(hYear),
      ...buildIsraelSchedule(hYear + 1)
    ];

    for (const entry of sched) {
      if (entry.rd >= todayRD) {
        const shabbatDate = rdToDate(entry.rd);
        return {
          names: entry.names,
          display: entry.names.join(' - '),
          shabbatDate,
          hebrewYear: hYear
        };
      }
    }
    return { names: ['בראשית'], display: 'בראשית', shabbatDate: date, hebrewYear: hYear };
  }

  function formatHebrewDate(date = new Date()) {
    try {
      return new Intl.DateTimeFormat('he-IL-u-ca-hebrew', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(date);
    } catch (e) {
      return date.toLocaleDateString('he-IL');
    }
  }

  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/["״׳']/g, '')
      .replace(/[_-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fileMatchesParasha(item, parashaNames) {
    const names = Array.isArray(parashaNames) ? parashaNames : [parashaNames];
    const haystack = ' ' + normalizeText(item.displayName + ' ' + item.name + ' ' + item.path) + ' ';
    for (const pName of names) {
      const def = PARASHOT.find((p) => p.name === pName);
      const aliases = def ? def.aliases : [pName];
      for (const alias of aliases) {
        const normAlias = normalizeText(alias);
        if (!normAlias) continue;
        // מילים קצרות מאוד (נח / בא / צו / ראה) נבדקות בגבולות מילה כדי למנוע התאמות שגויות
        if (normAlias.length <= 3) {
          const rx = new RegExp('(^|[\\s\\(\\[\\.,/])' + normAlias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[\\s\\)\\]\\.,/])');
          if (rx.test(haystack)) return true;
        } else {
          if (haystack.includes(normAlias)) return true;
        }
      }
    }
    return false;
  }

  function getAllParashot() {
    return PARASHOT.map((p) => ({ name: p.name, book: p.book }));
  }

  return {
    getUpcomingParasha,
    formatHebrewDate,
    fileMatchesParasha,
    getAllParashot,
    normalizeText
  };
})();
