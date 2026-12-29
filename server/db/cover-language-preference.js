const countriesByLanguage = {
  ar: "AE BH DZ EG IQ JO KW LB LY MA OM PS QA SA SD SY TN YE",
  bg: "BG",
  cs: "CZ",
  de: "AT CH DE LI",
  es: "AR BO CL CO CR CU DO EC ES GQ GT HN MX NI PA PE PR PY SV UY VE",
  et: "EE",
  fi: "FI",
  fil: "PH",
  fr: "FR LU MC",
  ga: "IE",
  he: "IL",
  it: "IT SM VA",
  ja: "JP",
  ko: "KR KP",
  nl: "BE NL SR",
  pl: "PL",
  pt: "AO BR CV GW MZ PT ST TL",
  ro: "MD RO",
  ru: "RU",
  sv: "SE",
  vi: "VN",
  zh: "CN SG TW",
};

const languageByCountry = new Map(Object.entries(countriesByLanguage)
  .flatMap(([language, countries]) => countries.split(" ").map(country => [country, language])));
const supported = new Set(["en", ...Object.keys(countriesByLanguage)]);

function defaultCoverLanguages(activeCountry, lastCountry) {
  const validCountry = value => /^[A-Z]{2}$/.test(value) && !["XX", "ZZ"].includes(value);
  const local = languageByCountry.get([activeCountry, lastCountry]
    .map(value => String(value ?? "").toUpperCase()).find(validCountry));
  return local ? ["en", local] : ["en"];
}

function normalizeCoverLanguages(value) {
  if (!Array.isArray(value)) return undefined;
  const codes = value.map(code => code === 'pt-br' ? 'pt' : code);
  return [...new Set(codes.filter(code => supported.has(code)))].sort();
}

function validEditionLanguage(value) {
  return value == null || supported.has(value);
}

function backfillCoverLanguages(db) {
  const key = 'cover_display_languages_backfill';
  const readMarker = db.prepare('SELECT 1 FROM admin_settings WHERE key = ?');
  if (readMarker.get(key)) return;
  const players = db.prepare('SELECT id, active_country, last_country, ui_prefs FROM users');
  const save = db.prepare('UPDATE users SET ui_prefs = ? WHERE id = ?');
  db.transaction(() => {
    if (readMarker.get(key)) return;
    for (const player of players.all()) {
      let prefs;
      try { prefs = JSON.parse(player.ui_prefs); } catch {}
      if (!prefs || typeof prefs !== 'object' || Array.isArray(prefs)) prefs = {};
      if (!Array.isArray(prefs.coverDisplayLanguages)) {
        prefs.coverDisplayLanguages = defaultCoverLanguages(player.active_country, player.last_country);
      }
      delete prefs.hideCyrillicCovers;
      save.run(JSON.stringify(prefs), player.id);
    }
    db.prepare('INSERT INTO admin_settings (key, value) VALUES (?, ?)').run(key, '1');
  }).immediate();
}

module.exports = { backfillCoverLanguages, defaultCoverLanguages, normalizeCoverLanguages, validEditionLanguage };
