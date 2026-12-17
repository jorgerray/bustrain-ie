/**
 * Bus&Train · Trains and buses in Ireland
 * Web App de Google Apps Script.
 *
 * - doGet() sirve la página y le pasa los parámetros de una búsqueda compartida.
 * - fetchFeed() descarga el GTFS en el servidor con UrlFetchApp: así el navegador
 *   recibe el ZIP ya en base64 y no depende del CORS de cada operador.
 * - diagnostico() comprueba desde el editor que los archivos están y que la
 *   plantilla se evalúa.
 *
 * Datos: GTFS de Transport for Ireland (National Transport Authority), CC BY 4.0,
 * vía Mobility Database; y TransXchange de Translink (OpenDataNI), Open
 * Government Licence v3.0, convertido a GTFS por el proceso automático.
 */

const BUSTRAIN_FEEDS = {
  luas: {
    url: 'https://files.mobilitydatabase.org/mdb-2638/latest.zip',
    name: 'luas.zip',
    label: 'Luas'
  },
  irishrail: {
    url: 'https://files.mobilitydatabase.org/mdb-2637/latest.zip',
    name: 'irishrail.zip',
    label: 'Irish Rail'
  }
};

/** Parámetros que puede traer una búsqueda compartida. */
const BUSTRAIN_PARAM_KEYS = ['o', 'd', 'f', 't', 'la', 'du', 'tr', 'noc', 'walk'];

/** Escapa texto para incrustarlo en la página de error. */
function bustrainEscape(s) {
  return String(s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
  });
}

function doGet(e) {
  const src = (e && e.parameter) || {};
  const params = {};
  BUSTRAIN_PARAM_KEYS.forEach(function (k) {
    if (src[k] !== undefined && src[k] !== '') params[k] = String(src[k]).slice(0, 120);
  });

  let appUrl = '';
  try { appUrl = ScriptApp.getService().getUrl() || ''; } catch (err) { appUrl = ''; }

  // F16 · PWA: manifest e icono servidos por el propio script.
  if (params.page === 'manifest') {
    const m = {
      name: 'Bus&Train tracker', short_name: 'Bus&Train',
      description: 'Bus and train in one search: Ireland and Northern Ireland.',
      start_url: (appUrl || '') + '?lang=es', scope: '/',
      display: 'standalone', background_color: '#ffffff', theme_color: '#0f7b4f',
      lang: 'es', icons: [{ src: (appUrl || '') + '?page=icon', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      shortcuts: [{ name: 'Mis salidas', url: (appUrl || '') + '?panel=departures' }]
    };
    return ContentService.createTextOutput(JSON.stringify(m)).setMimeType(ContentService.MimeType.JSON);
  }
  if (params.page === 'icon') {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192">' +
      '<rect width="192" height="192" rx="34" fill="#0f7b4f"/>' +
      '<rect x="46" y="52" width="100" height="66" rx="12" fill="#fff"/>' +
      '<circle cx="70" cy="128" r="10" fill="#fff"/><circle cx="122" cy="128" r="10" fill="#fff"/>' +
      '<rect x="60" y="66" width="30" height="20" rx="4" fill="#0f7b4f"/>' +
      '<rect x="102" y="66" width="30" height="20" rx="4" fill="#0f7b4f"/>' +
      '<rect x="86" y="96" width="20" height="10" rx="3" fill="#0f7b4f"/></svg>';
    return ContentService.createTextOutput(svg).setMimeType(ContentService.MimeType.XML);
  }

  const boot = { gas: true, params: params, appUrl: appUrl, busFeed: BUS_MODEL_URL || '' };

  try {
    const t = HtmlService.createTemplateFromFile('Index');
    t.boot = JSON.stringify(boot).replace(/</g, '\\u003c');
    return t.evaluate()
      .setTitle('Bus&Train · Trains and buses in Ireland')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (err) {
    // Mejor una página que explique el fallo que un error 500 sin mensaje.
    return HtmlService.createHtmlOutput(
      '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>Bus&Train · configuration error</title></head>' +
      '<body style="font-family:system-ui,sans-serif;max-width:640px;margin:3rem auto;padding:0 1rem;line-height:1.5">' +
      '<h1 style="font-size:1.3rem">The app could not be loaded</h1>' +
      '<p><code>' + bustrainEscape(err && err.message ? err.message : err) + '</code></p>' +
      '<p>Run <code>diagnostico()</code> in the Apps Script editor and check the log: ' +
      'it tells you which file is missing or incomplete.</p>' +
      '<p>Make sure <code>Index.html</code>, <code>Styles.html</code> and ' +
      '<code>AppJs.html</code> exist with exactly those names.</p>' +
      '</body></html>'
    ).setTitle('Bus&Train · configuration error');
  }
}

/** Inserta una plantilla parcial (Styles.html, AppJs.html). */
function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/**
 * Descarga un GTFS y lo devuelve en base64.
 * El navegador lo convierte a ArrayBuffer y lo procesa como si lo hubiera
 * cargado el usuario.
 */
function fetchFeed(kind) {
  const src = BUSTRAIN_FEEDS[kind];
  if (!src) throw new Error('Unknown source: ' + kind);

  const res = UrlFetchApp.fetch(src.url, {
    muteHttpExceptions: true,
    followRedirects: true,
    validateHttpsCertificates: true
  });

  const code = res.getResponseCode();
  if (code !== 200) throw new Error('The server answered HTTP ' + code);

  const bytes = res.getBlob().getBytes();
  if (!bytes || !bytes.length) throw new Error('The file arrived empty.');
  if (bytes.length > 24 * 1024 * 1024) {
    throw new Error('The file is over 24 MB; download it and load it by hand.');
  }

  return {
    b64: Utilities.base64Encode(bytes),
    name: src.name,
    size: bytes.length
  };
}

/** Dominios desde los que la app puede pedir un GTFS al servidor. */
const BUSTRAIN_BUS_HOSTS = ['files.mobilitydatabase.org'];

/**
 * Descarga un GTFS de autobús y lo devuelve en base64.
 * Solo se usa si el navegador no puede descargarlo directamente.
 */
function fetchBusFeed(url) {
  const m = /^https:\/\/([^/]+)\//.exec(String(url || ''));
  if (!m || BUSTRAIN_BUS_HOSTS.indexOf(m[1]) < 0) {
    throw new Error('Origin not allowed.');
  }
  const res = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true,
    followRedirects: true,
    validateHttpsCertificates: true
  });
  if (res.getResponseCode() !== 200) throw new Error('HTTP ' + res.getResponseCode());
  const bytes = res.getBlob().getBytes();
  if (!bytes || !bytes.length) throw new Error('The file arrived empty.');
  return { b64: Utilities.base64Encode(bytes), size: bytes.length };
}

/**
 * Paquete de autobús ya procesado (bus.json.gz), publicado por la tarea
 * automática. Pega aquí la URL de tu repositorio y la app se actualizará sola
 * cada 2 días; el paquete embebido queda como respaldo.
 * Ejemplo: 'https://raw.githubusercontent.com/USUARIO/bustrain-ie/feed/bus.json.gz'
 */
const BUS_MODEL_URL = 'https://raw.githubusercontent.com/jorgerray/bustrain-ie/feed/bus.json.gz';

/**
 * Descarga el paquete de autobús en el servidor (respaldo si el navegador no
 * puede, por CORS o por red). La URL es fija y vive en este archivo, así que no
 * se acepta ninguna dirección del cliente.
 */
function fetchBusModel() {
  if (!BUS_MODEL_URL) throw new Error('BUS_MODEL_URL is empty.');
  if (!/^https:\/\//.test(BUS_MODEL_URL)) throw new Error('BUS_MODEL_URL must be https.');

  const res = UrlFetchApp.fetch(BUS_MODEL_URL + '?v=' + Date.now(), {
    muteHttpExceptions: true,
    followRedirects: true,
    validateHttpsCertificates: true
  });
  const code = res.getResponseCode();
  if (code !== 200) throw new Error('The bus feed answered HTTP ' + code);

  const bytes = res.getBlob().getBytes();
  if (!bytes || !bytes.length) throw new Error('The bus feed arrived empty.');
  if (bytes.length > 24 * 1024 * 1024) throw new Error('The bus feed is over 24 MB.');

  return {
    b64: Utilities.base64Encode(bytes),
    name: 'bus.json.gz',
    size: bytes.length
  };
}

/** Comprueba que los archivos están, su tamaño y que la plantilla se evalúa. */
function diagnostico() {
  const esperado = { Index: 10000, Styles: 18000, AppJs: 80000, BusData: 600000, TrainData: 50000 };
  ['Index', 'Styles', 'AppJs', 'BusData', 'TrainData'].forEach(function (n) {
    try {
      const c = HtmlService.createHtmlOutputFromFile(n).getContent();
      const min = esperado[n] || 0;
      Logger.log('%s %s: %s bytes%s', c.length >= min ? 'OK   ' : 'SHORT', n, c.length,
        c.length >= min ? '' : ' (expected ~' + min + '; it may be truncated)');
      if (n === 'AppJs' && /<!DOCTYPE|<html/i.test(c)) {
        Logger.log('ERROR: AppJs.html contains HTML; it must be JavaScript only.');
      }
      if (n === 'AppJs' && (c.indexOf('APP_VERSION') < 0 || c.indexOf('busTopOps') < 0)) {
        Logger.log('WARNING: AppJs.html does not look like the Ireland build.');
      }
      if (n === 'BusData' && c.indexOf('window.BUS_GZ') < 0) {
        Logger.log('ERROR: BusData.html does not contain window.BUS_GZ.');
      }
      if (n === 'TrainData' && c.indexOf('window.TRAIN_GZ') < 0) {
        Logger.log('ERROR: TrainData.html does not contain window.TRAIN_GZ.');
      }
      if (n === 'Index' && c.indexOf('BUSTRAIN_BOOT') < 0) {
        Logger.log('WARNING: Index.html does not define BUSTRAIN_BOOT.');
      }
    } catch (e) {
      Logger.log('MISSING %s: %s', n, e.message);
    }
  });

  Logger.log('doGet: %s | include: %s | fetchFeed: %s',
    typeof doGet, typeof include, typeof fetchFeed);

  if (BUS_MODEL_URL) {
    Logger.log('BUS MODEL: %s', BUS_MODEL_URL);
    try {
      const r = UrlFetchApp.fetch(BUS_MODEL_URL + '?v=' + Date.now(), { muteHttpExceptions: true });
      Logger.log('BUS MODEL: HTTP %s, %s bytes', r.getResponseCode(),
        r.getBlob().getBytes().length);
    } catch (e) {
      Logger.log('BUS MODEL ERROR: %s', e.message);
    }
  } else {
    Logger.log('BUS MODEL: not configured (BUS_MODEL_URL is empty). The bundled copy is used.');
  }

  try {
    const t = HtmlService.createTemplateFromFile('Index');
    t.boot = JSON.stringify({ gas: true, params: {}, appUrl: '' });
    const out = t.evaluate().getContent();
    Logger.log('TEMPLATE OK: %s bytes', out.length);
    if (out.indexOf('BUSTRAIN_BOOT = null') >= 0) {
      Logger.log('WARNING: the template did not receive boot (old Code.gs?).');
    }
  } catch (e) {
    Logger.log('TEMPLATE ERROR: %s', e.message);
  }
}

/** Ejecuta esto desde el editor para comprobar que las fuentes responden. */
function testFuentes() {
  Object.keys(BUSTRAIN_FEEDS).forEach(function (k) {
    const r = UrlFetchApp.fetch(BUSTRAIN_FEEDS[k].url, { method: 'head', muteHttpExceptions: true });
    Logger.log('%s -> HTTP %s · %s bytes', k, r.getResponseCode(),
      (r.getHeaders()['Content-Length'] || '?'));
  });
}

/* ============================================================
   Vigilancia del feed de trenes
   ------------------------------------------------------------
   Los GTFS de Irish Rail y Luas los publica la NTA y se refrescan
   a diario. Esta tarea mira si el ZIP de Irish Rail ha cambiado
   (cabecera Last-Modified / ETag, sin descargarlo) y avisa por
   correo cuando aparece una versión nueva o cuando pasa demasiado
   tiempo sin ninguna. No toca la app: es solo un aviso para ti.
   ============================================================ */

const TRAIN_FEED_URL = 'https://files.mobilitydatabase.org/mdb-2637/latest.zip';
const TRAIN_PROPS = ['tren_lastmod', 'tren_etag', 'tren_cambio', 'tren_aviso', 'tren_destino'];
const TRAIN_DIAS_SIN_CAMBIO = 30;   // aviso si el feed lleva un mes sin renovarse

/** Destinatario de los avisos: el email del dueño del script o el que fijes. */
function trenDestino_(props) {
  return props.getProperty('tren_destino') || Session.getEffectiveUser().getEmail();
}

/** Mira la cabecera del ZIP. Devuelve {lastmod, etag, ok}. */
function trenCabecera_() {
  const r = UrlFetchApp.fetch(TRAIN_FEED_URL, { method: 'head', muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return { ok: false, code: r.getResponseCode() };
  const h = r.getHeaders();
  const get = (k) => {
    const key = Object.keys(h).filter(function (x) { return x.toLowerCase() === k; })[0];
    return key ? String(h[key]) : '';
  };
  return { ok: true, lastmod: get('last-modified'), etag: get('etag') };
}

/**
 * Tarea semanal: comprueba si el feed de Irish Rail ha cambiado.
 * Devuelve un texto con el resultado (visible en el editor y en el correo).
 */
function revisarTren() {
  const props = PropertiesService.getScriptProperties();
  const cab = trenCabecera_();
  if (!cab.ok) {
    Logger.log('Irish Rail: la descarga de cabecera falló (HTTP %s).', cab.code);
    return 'Error HTTP ' + cab.code;
  }
  const antesMod = props.getProperty('tren_lastmod') || '';
  const antesTag = props.getProperty('tren_etag') || '';
  const cambio = (cab.lastmod && cab.lastmod !== antesMod) || (cab.etag && cab.etag !== antesTag);
  const destino = trenDestino_(props);
  const ahora = new Date();

  if (cambio) {
    props.setProperties({ tren_lastmod: cab.lastmod, tren_etag: cab.etag, tren_cambio: ahora.toISOString() });
    if (antesMod || antesTag) {
      MailApp.sendEmail({
        to: destino,
        subject: 'Bus&Train Ireland · Irish Rail has published a new GTFS',
        body: 'The Irish Rail feed (mdb-2637) has changed.\n\n' +
          'Before: ' + (antesMod || 'not recorded') + '\n' +
          'Now: ' + (cab.lastmod || 'no date') + '\n\n' +
          'The app picks it up on its own on the next visit (it refreshes every 2 days).\n' +
          'To refresh the embedded copy too, regenerate TrainData.html with build_data.py.\n\n' +
          TRAIN_FEED_URL
      });
    }
    return 'Change detected: ' + (cab.lastmod || 'no date');
  }

  // Sin cambios: avisar si lleva demasiado tiempo parado.
  const desde = props.getProperty('tren_cambio') || ahora.toISOString();
  if (!props.getProperty('tren_cambio')) props.setProperty('tren_cambio', desde);
  const dias = Math.floor((ahora.getTime() - new Date(desde).getTime()) / 86400000);
  if (dias >= TRAIN_DIAS_SIN_CAMBIO) {
    const ultimoAviso = props.getProperty('tren_aviso') || '';
    const diasDesdeAviso = ultimoAviso ? Math.floor((ahora.getTime() - new Date(ultimoAviso).getTime()) / 86400000) : 999;
    if (diasDesdeAviso >= 7) {   // como mucho un correo por semana
      props.setProperty('tren_aviso', ahora.toISOString());
      MailApp.sendEmail({
        to: destino,
        subject: 'Bus&Train Ireland · the Irish Rail timetable has not changed for ' + dias + ' days',
        body: 'The Irish Rail feed (mdb-2637) has not published a new version for ' + dias + ' days.\n\n' +
          'Last header: ' + (cab.lastmod || 'no date') + '\n\n' +
          'The app keeps working with what it has, but its times may be out of date. ' +
          'Worth checking the feed page.\n\n' +
          'https://mobilitydatabase.org/feeds/gtfs/mdb-2637'
      });
    }
    return 'No change for ' + dias + ' days (notified)';
  }
  return 'No change (' + dias + ' days since the last one)';
}

/** Instala la tarea semanal. Ejecútala una vez desde el editor. */
function crearTriggerTren() {
  eliminarTriggerTren();
  ScriptApp.newTrigger('revisarTren').timeBased().everyWeeks(1).onMonday().atHour(9).create();
  Logger.log('Tarea semanal creada: revisarTren, lunes a las 9:00.');
}

/** Quita la tarea si ya no la quieres. */
function eliminarTriggerTren() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'revisarTren') ScriptApp.deleteTrigger(t);
  });
}

/** Fija un destinatario distinto (por defecto, el dueño del script). */
function trenDestinatario(email) {
  PropertiesService.getScriptProperties().setProperty('tren_destino', email);
  Logger.log('Avisos del feed de tren a: %s', email);
}