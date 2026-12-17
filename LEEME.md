# Bus&Train · Trains and buses in Ireland and Northern Ireland

Web App de Google Apps Script que cubre **toda la isla de Irlanda**. Una sola
búsqueda devuelve trenes y autobuses mezclados: Irish Rail (InterCity, Commuter
y DART), Luas, NI Railways (incluido el Enterprise Belfast–Dublín), la red de
autobuses de Transport for Ireland (Bus Éireann, Dublin Bus, Go-Ahead, Local
Link y los operadores privados) y la de Translink (Metro, Glider, Ulsterbus y
Goldliner). Los horarios salen del feed; para el precio, cada resultado enlaza al
operador y a Trainline con un clic.

Cuando no hay un viaje directo, la app propone **conexiones con un enlace**, por
ejemplo Cork → Dublín en autobús y Dublín → Belfast en tren o autobús, con el
tiempo de espera a la vista.

La interfaz está en inglés, con los nombres de estación tal como los publican la
NTA y Translink (Dublin Heuston, Cork Kent, Belfast Grand Central…). La
documentación va en español.

## Archivos

| Archivo | Qué es | Tamaño |
|---|---|---|
| `Code.gs` | Servidor: `doGet`, `include`, `fetchFeed`, `fetchBusModel`, `diagnostico` y la vigilancia del feed. | 15,4 KB |
| `Index.html` | Plantilla de la página, con el logo incrustado. | 31,3 KB |
| `Styles.html` | Hoja de estilos (paleta verde). | 29,4 KB |
| `AppJs.html` | Todo el JavaScript de la aplicación, minificado. | 106,9 KB |
| `BusData.html` | Red de autobuses ya procesada: `window.BUS_GZ`. | 752,6 KB |
| `TrainData.html` | Trenes embebidos (Irish Rail, Luas y NI Railways): `window.TRAIN_GZ`. | 60,1 KB |
| `appsscript.json` | Manifiesto: Web App, zona `Europe/Dublin` y permiso `script.external_request`. | 312 B |

`Index.html` es una **plantilla**: solo funciona abierta desde la URL publicada
de Apps Script (`/exec`), no desde el editor ni desde Drive.

## Puesta en marcha

1. Entra en <https://script.google.com> y crea un **proyecto nuevo** (no lo
   pegues en el proyecto de otra app: cada Web App necesita su propio `doGet`).
2. Crea los archivos con los nombres exactos de la tabla y pega el contenido:
   **Archivo → Nuevo → Secuencia de comandos** para `Code.gs` y **Archivo →
   Nuevo → HTML** para los cinco `.html`.
3. Abre `appsscript.json` con **Configuración del proyecto → Mostrar el archivo
   de manifiesto** y pega su contenido.
4. Implementa: **Implementar → Nueva implementación → Aplicación web**.
   - *Ejecutar como*: **Yo**.
   - *Quién tiene acceso*: **Cualquier persona**.
5. Autoriza los permisos la primera vez (solo acceso a internet para descargar
   los GTFS).
6. Abre la URL que termina en `/exec`.

Cada cambio de código necesita **Nueva implementación** (o *Gestionar
implementaciones → Editar → Nueva versión*); si no, `/exec` sigue sirviendo la
versión anterior.

## Comprobar la instalación

Selecciona `diagnostico` en el editor y pulsa **Ejecutar**. En el registro
verás algo así:

```
OK    Index: 32006 bytes
OK    Styles: 30077 bytes
OK    AppJs: 109473 bytes
OK    BusData: 770673 bytes
OK    TrainData: 61570 bytes
TEMPLATE OK: 1003799 bytes
```

Si algo sale como `MISSING` o `SHORT`, se pegó incompleto o con otro nombre.
`BusData.html` es el más largo (753 KB): si se corta al copiar, la página se ve
pero no encuentra ningún autobús. `AppJs.html` debe contener `APP_VERSION` y
`busTopOps`.

## Uso

1. Al abrir la página, los autobuses ya están dentro de `BusData.html` y los
   trenes de `TrainData.html`: la búsqueda está lista en unos segundos, sin
   descargas ni cuota.
2. Escribe origen y destino. El autocompletado mezcla estaciones de tren y
   localidades de autobús: «Cork» aparece una vez y sirve para ambos; «Dublin»
   ofrece la ciudad (todos los buses) y cada estación de tren y Luas.
3. Elige fecha y hora y pulsa **Search journeys**. La barra de resultados tiene
   el selector **All / Train / Bus** con el número de cada uno, orden por hora,
   duración, y filtro por operador.
4. La app **no carga ficheros a mano**: ni GTFS ni tarifas. El autobús viene
   embebido y se refresca solo desde el paquete remoto (ver «Qué se actualiza
   solo»). No se muestra ningún precio inventado: cada resultado enlaza al
   operador y a Trainline, donde se ve la tarifa real.

## Enlaces profundos: comprobación periódica

Los enlaces a operadores y a Trainline no se dan por buenos para siempre.

- `check_links.py` (en la carpeta `feed/`) recorre **26 enlaces**: 21 operadores,
  Trainline y las tres fuentes de datos.
- Método: **HEAD primero, GET como respaldo**; sigue redirecciones y guarda la
  URL final.
- Clasificación: **2xx/3xx → `ok`** · **401/403/405/406/429/502/503 → `blocked`**
  (el sitio rechaza bots; nunca se marca muerto por un 403) · **404/410 o error
  de red → `broken`**.
- Además valida las **258 estaciones de Trainline** contra su catálogo abierto
  (`tl_stations.json`): si un identificador desaparece, el enlace está roto
  aunque la portada responda.
- Salida: `links.json` con `url · tipo · estado · código · fecha de comprobación
  · fecha de regeneración`, publicado en la rama `feed` junto a `bus.json.gz`.
- La app lo lee (caché de un día) y pinta un **punto verde, ámbar o rojo** en
  cada enlace de compra, con la fecha y el código en el tooltip. Al pie:
  «Enlaces comprobados el dd/mm/aaaa».

Estado de la última ejecución real (08/12/2026): **23 vivos, 2 bloqueados por
anti-bot (Go-Ahead y Transport for Ireland), 0 roto** y **258/258 estaciones
válidas**.

## Funciones de la interfaz

| | Qué hace |
|---|---|
| **F1 Etiquetas** | `⚡ Más rápido`, `🎯 Directo` y `⚖️ Equilibrado` calculados sobre el conjunto de resultados; nunca se pisan entre sí. |
| **F2 Navegación por días** | `‹ fecha ›` en la cabecera de resultados; cambia el día y vuelve a buscar. |
| **F3 Resumen** | «55 servicios · primero 06:00 · último 22:25 · mínimo 2 h 28 min». |
| **F4 Favoritos** | Selector de búsquedas guardadas con alias («Casa → Trabajo») y las últimas 5 búsquedas. En el navegador, sin cuenta. |
| **F5 Compartir** | `navigator.share()` si existe; si no, copia al portapapeles. |
| **F6 Paradas** | Cada salida de tren despliega sus paradas intermedias con hora. |
| **F9 Estado** | Chip `Programado` en todas las tarjetas. Ni Irish Rail ni Translink publican GTFS-RT aquí, así que no se inventa «en vivo». |
| **F10 Comparador** | Bloque «Bus o tren, lado a lado» con la mejor opción de cada modo en la misma franja horaria y la diferencia de duración. |
| **F13 Fecha de datos** | «actualizados el dd/mm/aaaa» junto al recuento de trayectos. |
| **F14 Tamaño de letra** | Tres niveles en la cabecera (16/17/19 px), guardados en el navegador. |
| **F15 Aviso** | «Informar de un problema» al pie, con la ruta, la fecha y la URL ya rellenadas. |

**Pendientes de esta lista**: F7 (líneas que sirven una parada), F11 y las fases
de idioma posteriores a ES/EN (CA/EU/GL en España; GA/PL/RO/HI en Irlanda).

## Safari: los campos de hora

`input[type="time"]` nativo se dibuja distinto en cada navegador: Safari le pone
su propia rueda interna, centra el texto y desborda la casilla. Por eso **los
dos campos de hora («Salir después de» y «Llegar antes de») son campos de texto
propios**, no controles nativos:

- Formato `HH:MM`, teclado numérico en móvil (`inputmode="numeric"`).
- Se acepta lo que se escriba y se normaliza al salir del campo: `930` → `09:30`,
  `0930` → `09:30`, `9` → `09:00`, `120` → `01:20`. Los minutos se limitan a 59
  y la hora a 23.
- Flechas ↑/↓ suman o restan 15 minutos.
- Vacío en «Llegar antes de» significa «sin límite»; en «Salir después de»,
  vuelve a `00:00`.
- El valor se normaliza también al enviar el formulario, así que nunca llega a
  la búsqueda un valor a medias.

El campo de **fecha** sigue siendo nativo a propósito: así conserva el
calendario del sistema. Su formato lo decide el navegador, no la web.

## Idiomas: inglés y español

La web está en los dos idiomas y se cambia sin recargar.

- **Botón `EN` / `ES`** en la barra superior, a la izquierda del conmutador de
  tema. El texto del botón es el idioma al que se cambiará.
- **Idioma inicial**: el del navegador. Si empieza por `es`, abre en español;
  cualquier otro, en inglés.
- **Se recuerda** en `localStorage` (`bustrain-ie-lang`), así que la elección
  se mantiene entre visitas.
- **Enlace directo**: `?lang=es` o `?lang=en` al final de la URL de `/exec`
  fuerza el idioma (útil para compartir o para un QR). El enlace de compartir
  que genera el botón «Link/Enlace» conserva el idioma activo.

Cómo está montado, para poder añadir textos nuevos:

- `Index.html` lleva un bloque `<script>` al principio con el diccionario
  (`EN` / `ES`) y las funciones `L()` y `BT_SET_LANG()`. Los textos fijos de la
  página se marcan con atributos: `data-i18n` (texto), `data-i18n-html`,
  `data-i18n-ph` (placeholder), `data-i18n-aria` y `data-i18n-title`.
- En `AppJs.html`, todo texto visible pasa por `L("clave")` o
  `L("clave", ...args)`; las claves con `{0}`, `{1}`… se rellenan con los
  argumentos.
- El cambio de idioma también retraduce los resultados ya pintados y el panel
  de datos, sin repetir la búsqueda.
- Las fechas y los números usan `en-IE` o `es-ES` según el idioma.

**Un límite que no se puede tocar desde el CSS**: los campos nativos de fecha y
hora los formatea el navegador con *su* idioma, no con el de la página. Un
navegador en inglés mostrará `23/11/2026` o `11/23/2026` y `12:00 AM` aunque la
web esté en español. Por eso el formato se deja tal cual: es el que el usuario
tiene configurado en su sistema.

## Conexiones con un enlace

Cuando no existe un viaje directo entre dos localidades, la app busca un punto
de enlace y combina dos tramos: autobús + autobús, autobús + tren o tren +
autobús. Los enlaces posibles son Dublín (Connolly, Heuston y Busáras), Belfast
(Grand Central y Lanyon Place), Cork, Galway, Limerick, Derry y Portadown.

- Solo se proponen esperas de **20 minutos a 2 horas**.
- De cada franja de media hora se muestra **la combinación más rápida**, para no
  llenar la lista con variantes del mismo viaje.
- Cada tramo lleva su operador, su línea y su propio enlace de compra: si los
  dos tramos son de compañías distintas, hay que comprar en cada una.

Es la forma de resolver trayectos como Cork → Belfast (6 h 20 min vía Dublín) o
Galway → Derry, que ninguna compañía vende como servicio único.

## Autobuses: qué hay dentro

`BusData.html` lleva la red completa de TFI procesada en un modelo compacto:

- **152.935 servicios**, 10.484 patrones de paradas y **606 localidades**.
- **74 operadores**: al sur, Bus Éireann y Expressway, Dublin Bus, Go-Ahead
  Ireland, TFI Local Link, Aircoach, Citylink, Dublin Express, JJ Kavanagh,
  Wexford Bus, Swords Express, Dublin Coach, Bernard Kavanagh y compañías
  locales. Al norte, **Metro & Glider** (13.056 servicios) y **Ulsterbus &
  Goldliner** (11.620).
- Vigencia del paquete: **12/11/2026 – 21/11/2027**.

Las paradas se agrupan por localidad, no por nombre de calle (el GTFS irlandés
llama a las paradas «South Terrace» o «City Hall», sin ciudad). La asignación se
hace por coordenadas con el callejero de GeoNames y se fusionan los suburbios
con su ciudad (Douglas → Cork, Swords → Dublin), salvo las localidades con
identidad propia (Dún Laoghaire, Bray, Malahide, Cobh, Tramore…). Los viajes que
no salen de su propia localidad —el urbano puro de Dublin Bus— se descartan: no
aportan a un buscador interurbano.

**Cómo se mantiene al día.** El GTFS nacional pesa 187 MB y los de Bus Éireann
y Dublin Bus, 93 y 42 MB: demasiado para descargarlos en el navegador de cada
visitante y muy por encima del límite de 24 MB de `UrlFetchApp`. Por eso la
conversión se hace fuera: un proceso automático descarga TFI y Translink, los
convierte y publica un paquete de **0,56 MB** (`bus.json.gz`) que la app baja
cada 2 días. La copia embebida es el punto de partida. Ver «Qué se actualiza
solo y qué no».

## Trenes: Irish Rail, Luas y NI Railways

- **Irish Rail**: 2.092 servicios semanales en 152 estaciones (InterCity,
  Commuter y DART).
- **Luas**: 2.558 servicios en 67 paradas (Red y Green).
- **NI Railways**: 1.142 servicios en 57 estaciones, con el **Enterprise
  Belfast–Dublín** (Grand Central, Portadown, Newry, Dundalk, Drogheda,
  Connolly) y las líneas de Bangor, Larne, Derry y Portadown.
- Los tres van embebidos en `TrainData.html` (61,6 KB). Irish Rail y Luas se
  **actualizan solos cada 2 días** desde Mobility Database (`mdb-2637` y
  `mdb-2638`); NI Railways llega con el paquete de autobús, porque Translink
  publica sus horarios en TransXchange, no en GTFS.

Los GTFS de tren que publica la NTA cubren unas **tres semanas** (en este
paquete, 20/11/2026 – 12/12/2026). La app los renueva sola cada 2 días, así que
en la práctica siempre hay trenes para las fechas próximas; si abres la app sin
red y con la copia embebida caducada, verás el aviso «Outside the loaded
calendar».

## Qué se actualiza solo y qué no

| Pieza | ¿Se actualiza sola? | Cómo |
|---|---|---|
| Trenes (Irish Rail, Luas) | **Sí, cada 2 días** | El navegador descarga `mdb-2637` y `mdb-2638`; si falla, el servidor con `fetchFeed`. |
| Autobuses y NI Railways | **Sí, cada 2 días** | Un robot regenera `bus.json.gz` y la app lo descarga desde `BUS_MODEL_URL`. |
| Aviso por correo del feed de tren | **Sí**, tras activarlo una vez | `crearTriggerTren()`, lunes a las 9:00. |
| Mapa de estaciones de Trainline | **No** | `build_tl_stations.py` cuando Trainline cambie ids o añada estaciones. |
| Código publicado | **No** | Cada cambio necesita **Nueva implementación** en Apps Script. |

**Trenes.** Si los datos tienen más de 2 días, se descargan en segundo plano
(Luas primero, 1 MB; después Irish Rail, 6,3 MB) y sustituyen a los embebidos.
El paquete embebido solo es el punto de partida.

**Autobuses.** El GTFS nacional pesa 187 MB (93 y 42 MB solo Bus Éireann y
Dublin Bus), así que no se descarga en el navegador. En su lugar, un proceso
automático lo convierte en un paquete de **0,47 MB** (`bus.json.gz`) y lo
publica en una URL fija; la app lo descarga cada 2 días y sustituye al
embebido. El paquete embebido en `BusData.html` queda como respaldo para la
primera visita o si no hay red.

Para montarlo hay que hacer **una vez** los cinco pasos de la carpeta `feed/`
(crear un repositorio, subir seis archivos, lanzar el flujo, copiar la URL y
pegarla en `BUS_MODEL_URL` de `Code.gs`). Después, todo es automático. Mientras
`BUS_MODEL_URL` esté vacío, la app usa el paquete embebido y no intenta
descargar nada.

**Comprobar que funciona.** Ejecuta `diagnostico()` en el editor: muestra
`BUS MODEL: HTTP 200, 470560 bytes` si la URL responde. La app, al aplicar una
versión nueva, cambia la fecha del panel de datos.

**Aviso de antigüedad.** Si el paquete de autobús supera **45 días**, aparece
bajo el panel de datos una línea discreta: «Bus timetables are N days old: they
may have changed.». El umbral está en `BUS_STALE_DAYS` (`AppJs.html`). El mismo
aviso cubre los trenes cuando solo queda la copia embebida y también ha
caducado.

**Correo de aviso.** Para que te llegue un correo cuando Irish Rail publique
versión nueva, ejecuta **una vez** desde el editor:

```
crearTriggerTren()
```

Queda los lunes a las 9:00 y avisa también si el feed lleva 60 días sin
cambiar. Destinatario: `trenDestinatario('tu@correo.com')`. Para probarlo a
mano: `revisarTren()`. Para quitarlo: `eliminarTriggerTren()`.

## Trainline y enlaces de compra

Trainline abrió Irlanda el **21 de octubre de 2026** y vende Irish Rail y los
principales autobuses (Expressway, Citylink, JJ Kavanagh, Wexford Bus, Dublin
Express y Aircoach). **No vende Belfast**, así que los trayectos desde o hacia
Irlanda del Norte solo ofrecen la web de Translink o Irish Rail. Cada resultado lleva **Compare on Trainline** con origen,
destino, fecha y hora ya puestos, y **Buy on** la web del operador.

### Cómo se elige la estación

El mapa de estaciones usa la base abierta de Trainline (ODbL,
`github.com/trainline-eu/stations`), solo filas de Irlanda dentro de su caja
geográfica y con `is_suggestable=t` (descarta duplicados antiguos). Para cada
estación se prueban, en este orden: nombre idéntico, sin el prefijo de la ciudad
(«Dublin Leixlip Confey» → «leixlip confey»), con «Station»/«Stn» quitado o
puesto, «and» ↔ «&», y sin el apellido de la estación («Cork Kent» → «cork»).

**Nunca se empareja por parecido.** Antes se hacía y producía nueve enlaces a
otra provincia (Carrigaloe → Carracastle, a 232 km; Portadown → Portlaoise, a
164 km). Ahora cada enlace se verifica por coordenadas: si la estación de
Trainline está a más de **25 km**, se descarta y el resultado se queda sin
enlace. Es preferible no ofrecer enlace a mandar al usuario a otro condado.

Resultado comprobado: **258 estaciones con enlace, 0 a más de 25 km**, y 23
estaciones de Irish Rail sin enlace (cercanías que Trainline no lista: Kishoge,
Pelletstown, M3 Parkway, Fota, Carrigaloe, Rushbrooke…).

- **Luas no se vende en Trainline**: sus resultados solo enlazan a
  `www.luas.ie`. Ojo con el dominio: `https://luas.ie` **sin `www` tiene un
  certificado que no cubre el nombre** y el navegador da error; por eso el
  enlace usa `www.luas.ie`.
- **Belfast y las estaciones de Irlanda del Norte tampoco**: Trainline no
  publica la ruta Belfast–Dublin (su página `/train-times/belfast-to-dublin`
  devuelve 404), así que esos resultados solo enlazan a Irish Rail.
- Las ciudades de autobús se traducen al id de Trainline de su estación
  principal (Dublin, Cork, Galway, Limerick…). Si no está en el mapa, solo
  aparece el enlace del operador.

### Cómo se comprueba

`build/check_links.py` verifica que cada id exista, sea sugerible y esté en
Irlanda; `build/audit_geo.py` compara coordenadas y lista cualquier enlace a
más de 25 km. Los dos deben salir a cero antes de publicar.

## Enlaces profundos de los operadores

Irish Rail, Bus Éireann, Dublin Bus, Go-Ahead, Luas y Translink **no aceptan
ruta y fecha en la URL**: sus buscadores son formularios o aplicaciones que no
leen parámetros. Por eso el enlace profundo se resuelve con Trainline, que sí
los acepta, y al lado queda el enlace a la web del operador.

Cada operador de autobús enlaza a su web cuando existe (18 con dirección
propia: Bus Éireann, Expressway, Dublin Bus, Go-Ahead, TFI Local Link, Aircoach,
Citylink, Dublin Express, JJ Kavanagh, Wexford Bus, Swords Express, Dublin
Coach, Bernard Kavanagh, Matthews, Flight Link, West Cork Connect, Burkesbus y
Collins Coaches). Los operadores locales sin web propia caen en la portada de
Transport for Ireland: el GTFS trae 74 y el resto son empresas de una o dos
líneas. Metro, Glider, Ulsterbus, Goldliner y NI Railways enlazan a
**translink.co.uk**.

Dos avisos al comprobarlas: **transportforireland.ie** y
**goaheadireland.ie** responden 403 a peticiones automáticas (protección
anti-bot), aunque funcionan en un navegador normal; **locallink.ie** ya no es
un sitio propio y redirige a `transportforireland.ie/tfi-local-link/`, que es
la dirección que usa la app.

## Filtro de operador

El desplegable **All operators** lista los feeds de tren (Irish Rail, Luas) y
los **14 operadores de autobús con más servicios**; el resto se agrupa en
**Other operators**. Al elegir uno se muestran solo sus trayectos. Si no cubre
la ruta, aparece **Clear filters**.

## Regenerar los datos

En la carpeta `build/` están los scripts que producen `BusData.html`,
`TrainData.html` y `AppJs.html`:

```bash
python3 build_data.py        # descarga/lee el GTFS y escribe BusData y TrainData
python3 build_tl_stations.py # mapa de estaciones de Trainline
python3 adapt_appjs.py       # aplica los cambios de Irlanda al JS
python3 make_app.py          # minifica y monta AppJs.html
```

`build_data.py` espera un GTFS ya fusionado y un callejero. Para prepararlos
está `fetch_inputs.py`, que descarga el paquete nacional de TFI (Mobility
Database `mdb-2364`), los tres ZIP de Translink desde OpenDataNI, el callejero
de GeoNames (Irlanda y las localidades de Irlanda del Norte) y deja todo
convertido en `inputs/gtfs`:

```bash
python3 fetch_inputs.py --out inputs        # descarga, convierte y fusiona
python3 build_data.py --gtfs inputs/gtfs --geonames inputs/IE_NI.txt
```

La conversión de TransXchange a GTFS la hace `txc_to_gtfs.py` (sin depender de
terceros) y `merge_gtfs.py` une los tres GTFS en uno con prefijos por agencia.
El proceso completo tarda unos 4 minutos.

Para generar además el paquete remoto que consume la app:

```bash
python3 build_data.py --busfeed /ruta/de/publicacion   # escribe bus.json.gz
```

La carpeta `feed/` lleva ese mismo generador con un flujo de GitHub Actions
listo: reconstruye el paquete cada día y lo publica en una rama `feed`. Su
`README.md` explica los cinco pasos de puesta en marcha y las alternativas de
alojamiento (Pages, jsDelivr, S3, R2…).

## Fuentes y licencias

| Datos | Fuente | Licencia |
|---|---|---|
| Autobuses de la República | GTFS de Transport for Ireland (NTA), vía Mobility Database `mdb-2364` | CC BY 4.0 |
| Irish Rail y Luas | GTFS de la NTA, vía Mobility Database `mdb-2637` y `mdb-2638` | CC BY 4.0 |
| Metro, Glider, Ulsterbus, Goldliner y NI Railways | TransXchange de Translink en OpenDataNI, convertido a GTFS | Open Government Licence v3.0 |
| Localidades | GeoNames (IE y GB) | CC BY 4.0 |
| Identificadores de estación | `trainline-eu/stations` | Open Database License |

La app es un buscador **no oficial**: no vende billetes, no guarda datos y no
está asociada a la NTA, a Translink ni a Trainline. Los enlaces de compra llevan
a la web del operador o a Trainline.


## Cercanía, historial y salidas

Bajo el formulario hay una fila de accesos rápidos:

- **Cerca de mí** (F11): pide geolocalización y lista las localidades más próximas
  con su distancia. Usa `window.BUS_PLACES`, incrustado en `BusData.html`: 604
  localidades con coordenadas de GeoNames y del GTFS. Si el navegador deniega el
  permiso, se avisa y se puede usar el selector.
- **Ciudad**: Dublín, Cork, Galway, Limerick, Belfast y Derry. La elección se
  recuerda en el navegador.
- **Ahora** (F21): con una casa guardada, por la mañana propone salir de casa y
  por la tarde volver a ella. La primera vez pregunta cuál es la casa.
- **Historial** (F19): las últimas 10 búsquedas, con la distancia aproximada
  total. Se guarda solo en el navegador; no hay cuentas ni servidor.
- **Mis salidas** (F23): el próximo servicio de cada favorito, con hora de salida,
  llegada y duración.

Cada tren directo lleva además un desplegable **Ver trazado** (F18): un SVG
esquemático con las paradas del viaje, sin mapa base ni teselas externas.

## Avisos de servicio (F8)

La barra bajo la cabecera de resultados lee `alerts.json`, publicado por el robot
junto al resto del paquete. Fuente: alertas GTFS-RT de la NTA.

Para activarlo, añade el secreto `NTA_API_KEY` en el repositorio (Settings →
Secrets → Actions). Sin clave, el robot publica `status: unconfigured` y la web
muestra un aviso neutro con enlace al parte oficial: **nunca inventa incidencias**.

## Instalar como aplicación (F16)

`Code.gs` sirve un manifest en `?page=manifest` y un icono SVG en `?page=icon`, y
la página los enlaza al cargar. En Android y escritorio permite instalar la web.

**Lo que no es posible en Apps Script**: un service worker con caché offline. El
service worker exige servirse desde el mismo origen con alcance sobre la página, y
Apps Script entrega el HTML desde otro dominio, así que el navegador lo rechaza.
La instalación funciona; el modo sin conexión, no.

## Lo que necesita servidor propio

- **F20 · seguimiento en vivo** y **alertas push**: requieren GTFS-RT con clave y
  un servidor que consulte y notifique. La NTA devuelve 401 sin clave y Apps
  Script no puede mantener notificaciones push.
- **F17/F10b · combinación tren+bus**: ya está resuelto con los hubs de ciudad
  (un enlace por trayecto); una segunda fase con dos enlaces mixtos necesitaría
  ampliar el modelo.

## Límites y notas

- **Horarios teóricos**: el GTFS no incluye tiempo real ni incidencias.
- **Precios**: ni Irish Rail, ni la NTA ni Translink publican tarifas en sus feeds. La app no inventa ninguna: enlaza al operador y a Trainline.
- **Cuota**: cada actualización de tren son 7,3 MB; se hace cada 2 días como
  mucho y la hace el navegador del visitante, no tu cuenta.
- **Almacenamiento**: los feeds se guardan en el navegador (IndexedDB), no en tu
  cuenta de Google.
- **Enlaces compartidos**: el botón **Link** copia una URL `/exec?o=…&d=…&f=…`
  que reconstruye la búsqueda.
- **Atribución**: los datos del sur son de Transport for Ireland (National
  Transport Authority), CC BY 4.0; los del norte, de Translink vía OpenDataNI,
  Open Government Licence v3.0. El pie enlaza ambas, como exigen las licencias.
- **Irlanda del Norte en Trainline**: Trainline no vende Belfast, así que los
  trayectos desde o hacia allí no tienen enlace a Trainline y solo ofrecen la
  web del operador (Translink o Irish Rail).
- **Conexiones**: cada tramo se compra por separado y la espera no está
  garantizada por ninguna compañía.

## Si algo falla

- *«The app could not be loaded»* o error 500 en `/exec`: ejecuta
  `diagnostico()` y mira el registro. Casi siempre es un archivo que falta, que
  se llama distinto o que se pegó a medias.
- *La página se ve pero no responde*: `AppJs.html` truncado o de otra versión.
  Debe pesar ~91.000 bytes y contener `APP_VERSION`.
- *Se queda en «Loading saved data…»*: `AppJs.html` no llegó a ejecutarse;
  revisa que sea solo JavaScript dentro de `<script>`.
- *Aviso «Mixed versions»*: `Index.html` y `AppJs.html` no son del mismo ZIP.
- *No aparece ningún tren para una fecha*: mira el rango de validez que muestra
  la app; el GTFS de tren cubre unas semanas y se renueva solo.
- *No aparece ningún autobús*: `BusData.html` está truncado; vuelve a pegarlo.