# emergency-management-front

Consola web del operador del 112 para la gestión de emergencias en Cantabria.
Muestra la situación, los incidentes y los recursos, y permite dar de alta
avisos. Solo habla con la API REST del núcleo
([emergency-management](https://github.com/ivansanca/emergency-management-back)),
nunca directamente con Kafka ni con Neo4j.

Tiene la barra superior, la capa de datos, la pantalla de Situación (mapa y
lista de incidentes abiertos), el alta de avisos, el detalle de un incidente,
el histórico de incidentes y los recursos con su alta.

## Tecnologías

- Angular 22: componentes standalone, signals y sin zone.js
- Angular Material con un tema propio de Material 3
- Leaflet 1.9 con el mapa base del IGN
- Vitest para los tests, ESLint (angular-eslint) y Prettier

## Requisitos

- Node 26 y npm 11. La versión de Node está en `.nvmrc` (`nvm use`).
- Para trabajar con datos, el núcleo arrancado en http://localhost:8080, con
  Kafka y Neo4j (ver su README).

## Puesta en marcha

### 1. Levantar el núcleo

En el repositorio `emergency-management`:

1. Kafka: `docker compose up -d`
2. Neo4j en `bolt://localhost:7687`, sin autenticación y con los datos de la
   carpeta `neo4j` cargados.
3. La aplicación: `./mvnw spring-boot:run`

Para comprobar que está levantado:

```bash
curl http://localhost:8080/actuator/health
```

### 2. Arrancar la consola

```bash
npm ci
npm start
```

La consola queda en http://localhost:4200. `npm start` usa
[`proxy.conf.json`](proxy.conf.json): las peticiones a `/api` se reenvían al
núcleo en http://localhost:8080, así que el navegador solo habla con su propio
origen y el núcleo no necesita CORS.

Para comprobar el proxy (con el núcleo arrancado):

```bash
curl http://localhost:4200/api/zones
```

Si el núcleo no está arrancado, el proxy responde 502.

La búsqueda de direcciones va directamente del navegador a CartoCiudad
(`https://www.cartociudad.es/geocoder/api/geocoder`), que responde con
`Access-Control-Allow-Origin: *`: no pasa por el proxy. En el despliegue no
hace falta una entrada en nginx; si se añade una Content-Security-Policy,
`connect-src` tiene que incluir `https://www.cartociudad.es`. Los datos de
CartoCiudad son CC BY 4.0 («scne.es»): la atribución va bajo el campo de
dirección.

## Pantallas

| Ruta                | Pantalla                               |
| ------------------- | -------------------------------------- |
| `/situacion`        | Situación (inicio; `/` redirige aquí)  |
| `/incidentes`       | Histórico de incidentes                |
| `/incidentes/nuevo` | Alta de un aviso (botón «Nuevo aviso») |
| `/incidentes/:id`   | Detalle de un incidente                |
| `/recursos`         | Recursos                               |
| Cualquier otra      | «Página no encontrada»                 |

Cada área (`situation`, `incidents`, `resources`) se carga de forma perezosa,
en su propio fichero JavaScript.

### Situación

En [`features/situation`](src/app/features/situation), la pantalla de inicio:

- **Contadores:** incidentes abiertos, abiertos sin recursos asignados y
  recursos disponibles (`GET /api/resources?available=true`). Cuentan toda la
  región, sin los filtros. «Recursos disponibles» lleva a
  `/recursos?availability=available`.
- **Mapa** (`IncidentMap`, de `shared/map`): un marcador por incidente abierto,
  con el número de su nivel sobre el color de su gravedad. Los avisos dados
  por municipio no traen coordenadas: van en la capital de su municipio, con
  el borde discontinuo y «Ubicación aproximada» en su ficha. Al pulsar un
  marcador se abre una ficha con la gravedad, las detecciones, los recursos,
  la última detección y «Ver incidente».
- **Lista:** los mismos incidentes, del detectado más recientemente al que
  menos. Toda la fila lleva al detalle. Pasar por una fila resalta su marcador,
  y pulsar un marcador resalta su fila. Un incidente sin coordenadas ni
  municipio conocido solo está en la lista («Sin ubicación en el mapa»).
- **Filtros:** tipo de incendio y origen, en la dirección (`?type=…&source=…`),
  así que siguen puestos al volver del detalle. Filtran a la vez el mapa y la
  lista, en la consola: los incidentes abiertos ya están todos cargados.

Pide todos los incidentes `ACTIVE` en páginas de 100 (`allIncidents`, que
quita los repetidos si uno cambia de página entre dos peticiones) y lo recarga
todo cada 30 s. Si una recarga falla, sigue mostrando lo último que llegó.

La lista es la vía principal para un lector de pantalla: contiene todo lo que
hay en el mapa. El mapa tiene nombre («Mapa de incidentes abiertos») y sus
marcadores se alcanzan con el tabulador y se abren con Intro o espacio; Escape
cierra la ficha y devuelve el foco al marcador. Si el mapa base no carga (sin
internet), el mapa lo dice y los marcadores y la lista siguen funcionando.

### Mapa

`shared/map` lo comparten Situación y el alta:

- **Mapa base:** IGN Base, del servicio WMTS del IGN
  (`https://www.ign.es/wmts/ign-base`, capa `IGNBaseTodo`, rejilla
  `GoogleMapsCompatible`). Su licencia, la que declara el propio servicio, es
  CC BY 4.0 con la mención «scne.es»: va en la atribución del mapa.
- **Límites:** el mapa no sale del rectángulo que comprueba el núcleo
  (`CANTABRIA_BOUNDS`, en `cantabria.ts`) y no se aleja más allá de verlo
  entero.
- **Marcadores:** dibujados con `divIcon` (HTML y CSS), sin las imágenes de
  Leaflet.
- La lógica que no depende de Leaflet (posición de cada incidente, marcadores,
  filtros, contadores y orden) está en funciones aparte (`incident-markers.ts`,
  `situation-logic.ts`) con sus tests.

Los estilos de Leaflet van en `angular.json`, como estilos globales: pasan del
límite de tamaño de los estilos de un componente.

### Detalle de un incidente

En [`features/incidents/incident-detail`](src/app/features/incidents/incident-detail):

- **Cabecera** (`IncidentHeader`): placa de gravedad, «tipo en municipio»,
  estado, origen, detecciones, horas e identificador, y las acciones «Cambiar
  gravedad» (`SeverityDialog`, con los niveles del tipo) y «Cerrar incidente»
  (`CloseIncidentDialog`). Con el incidente cerrado no hay acciones.
- **Recomendación** (`RecommendationPanel`): la regla aplicada y una tarjeta
  por necesidad, con su nombre montado desde el catálogo («Autobomba forestal
  o rural»), los asignados sobre los pedidos, los recursos propuestos por
  tiempo de llegada y su ruta desde el parque, y «Asignar». Si faltan más
  recursos de los que se proponen, lo dice. Si la recomendación trae `surplus`
  (asignados que la regla ya no cuenta, sobre todo tras bajar la gravedad),
  encima de las necesidades sale «Sobran N recursos» con cada uno, su tipo
  («Tipo desconocido» si no tiene) y «Liberar». El nombre del recurso no viene
  en `surplus`: sale de las asignaciones del detalle.
- **Columna lateral** (`IncidentSidebar`): los recursos asignados ahora, con su
  parque y «Liberar» mientras el incidente está abierto, y el historial de
  detecciones, asignaciones y liberaciones.

«Liberar» abre `ReleaseResourceDialog`, que pide confirmación con el tipo y el
recurso y llama a `POST /api/incidents/{id}/assignments/{resourceId}/release`.
Con 200, la pantalla pone la recomendación de la respuesta (que propone un
sustituto si el recurso cubría una necesidad) sin volver a pedirla y recarga el
detalle y los recursos asignados. Con 404 o 409 (incidente cerrado, recurso que
ya no está asignado) el diálogo se cierra, la pantalla muestra el motivo del
núcleo y recarga todo, porque otro operador puede haber cambiado algo. Con el
núcleo caído, el diálogo sigue abierto para reintentar.

La pantalla vuelve a pedir el detalle, la recomendación y los recursos
asignados cada 30 s y después de cada acción. Si una recarga falla, sigue
mostrando lo último que llegó (`lastValueOf`); el aviso global ya dice que el
núcleo no responde. Con el incidente cerrado no pide la recomendación ni los
recursos asignados.

La ruta del núcleo empieza en el incidente; la pantalla la da la vuelta para
leerla desde el parque. El parque de los recursos asignados no viene en el
detalle: sale de `GET /api/resources?available=false`.

### Alta de un aviso

En [`features/incidents/new-incident`](src/app/features/incidents/new-incident),
con Signal Forms. Las reglas del formulario y el paso a las peticiones del
núcleo están en `report-form.ts`, aparte del componente:

- **Tipo y gravedad:** los tipos del catálogo, con su escala, y los niveles del
  tipo elegido con su descripción. Al cambiar de tipo, la gravedad se vacía.
- **Ubicación:** cuatro opciones, en radios: Municipio, Dirección, Mapa y
  Coordenadas. Solo se valida y se envía la elegida; lo escrito en las demás se
  conserva al cambiar de una a otra. El mapa nunca es la única vía.
  - **Municipio:** uno de `GET /api/zones`, buscado por nombre sin tener en
    cuenta mayúsculas ni tildes. Se envía su código (`zoneCode`).
  - **Dirección:** autocompletar con el geocodificador de CartoCiudad (IGN),
    desde 3 letras y 300 ms después de la última pulsación
    (`core/geocoding/address-search.ts`). Se filtra a Cantabria
    (`provincia_filter=Cantabria`) y al rectángulo del núcleo, y se dejan
    fuera los municipios, que tienen su propia opción. Las calles y los
    pueblos llegan sin punto: se pide con `find`. El punto se ve en un mapa
    pequeño con los incidentes abiertos, más o menos cerca según el tipo
    (zoom 18 para un portal o un lugar, 16 para una calle y 14 para un
    pueblo; el IGN Base llega a 19, donde ya pinta los números de portal).
    Se envían las coordenadas, y la dirección va al principio de la
    descripción («Dirección: CALLE ALTA 10, Santander. …») porque el núcleo
    no tiene un campo de dirección. Si CartoCiudad no responde, el formulario
    propone el mapa o el municipio.
  - **Corregir el punto:** al pulsar en el mapa pequeño se pide a CartoCiudad
    la dirección del punto nuevo (`reverseGeocode`); solo cuenta la última
    pulsación, y mientras llega no se puede enviar. La dirección enviada
    siempre corresponde al punto enviado:
    - si el portal que devuelve está a 100 m o menos, es la dirección del
      punto: pasa al campo y a la descripción;
    - si no, o si CartoCiudad no encuentra nada o no responde, la descripción
      dice «Cerca de: …» con la dirección conocida más próxima (ese portal o
      la última dirección que estaba en su punto) si está a 500 m o menos;
    - y si no hay ninguna tan cerca, la descripción no lleva dirección.
  - **Mapa:** el mapa compartido (`ReportPointMap`) dentro del formulario, con
    los incidentes abiertos. Al pulsar se pone el punto (solo dentro del
    rectángulo) y debajo se ven sus coordenadas. Si otra opción tiene un punto
    válido, empieza en él (primero la opción de la que se viene).
  - **Coordenadas:** escritas a mano, con coma decimal.
  - **Municipio del punto** (opcional), en Dirección, Mapa y Coordenadas, con
    el mismo autocompletar que la opción Municipio. Sin código, el núcleo
    asigna el municipio cuya capital está más cerca del punto, y cerca de un
    límite puede ser el de al lado; con él, se envía `zoneCode` junto con las
    coordenadas: el núcleo toma el municipio del código y mide desde el
    punto. Vacío, se envía solo el punto. La consola lo propone solo en un
    incendio estructural, porque un edificio es un portal y está en un
    municipio: el del portal más cercano si está a 100 m o menos (el mismo
    umbral que «Dirección»). Por dirección lo trae la dirección elegida o la
    del punto corregido, si es un portal; en el mapa y por coordenadas se pide
    con `reverseGeocode`, 300 ms después del último cambio. En un incendio
    forestal no propone nada: el portal más cercano puede estar al otro lado
    del límite. CartoCiudad da el nombre, que se busca en `GET /api/zones` con
    `zoneKey` (también con el artículo al final, «Corrales de Buelna, Los»);
    sin coincidencia o sin respuesta, no se propone nada. La propuesta se
    recalcula al mover el punto o cambiar de tipo, y el campo queda vacío
    mientras se pide; en cuanto el operador lo escribe, lo elige o lo borra,
    es suyo y no se toca.

  Los puntos tienen que caer en el mismo rectángulo que comprueba el núcleo
  (latitud 42,65–43,6 y longitud −4,95 a −3,05, límites incluidos). El
  rectángulo no está en el grafo ni en la API: si cambia en
  `IncidentEventValidator`, hay que cambiarlo en `CANTABRIA_BOUNDS`
  (`shared/map/cantabria.ts`).

- **Detalles:** descripción y hora de ocurrencia, opcionales. La hora se lee en
  hora de Madrid sea cual sea la zona del ordenador (`madridInstant`) y no
  puede ser posterior a ahora.

Al enviar:

- El id del aviso se crea una vez por formulario y va en todos los intentos, en
  la confirmación y como id de la detección, así que un reintento nunca
  duplica el incidente.
- Con un 202, la pantalla espera a que el núcleo lo registre y abre su
  detalle. Si tarda más de unos diez segundos, dice que el aviso está enviado
  y enlaza a su detalle.
- Un 400 se muestra junto al formulario y, si se sabe a qué campo se refiere
  (el núcleo solo manda el texto), también junto al campo.
- Con el núcleo caído, el aviso global lo dice y el formulario conserva lo
  escrito.
- Con un 409 por un incidente que puede ser el mismo (`NearbyIncidentDialog`),
  el operador elige: añadir su aviso a ese incidente como una detección más
  (sin coordenadas si el aviso era por municipio), registrarlo aparte
  (`confirmNew=true`, mismo id) o volver al formulario. Con `match: DISTANCE`
  el título da la distancia («… abierto a 501 m»); con `match: ZONE`, el
  municipio («… abierto en Cabuérniga») y explica que no se puede medir la
  distancia porque uno de los dos no tiene posición exacta.

### Histórico de incidentes

En [`features/incidents/incident-list`](src/app/features/incidents/incident-list),
todos los incidentes, abiertos y cerrados, en una tabla de Material:
gravedad, municipio, estado, origen, detecciones, recursos asignados, última
detección y cierre (con el año, en hora de Madrid). La gravedad es solo la
placa («IGP 2»): la descripción queda para los lectores de pantalla y el tipo
se deduce de la escala. Toda la fila lleva al detalle; el enlace del
municipio es el camino con el teclado.

- **Filtros**, que aplica el núcleo (`GET /api/incidents`): estado (por
  defecto todos), tipo, origen, municipio (autocompletar de `/api/zones`, con
  `ZoneFilter` de `shared/zones`) e intervalo de días. «Desde» y «Hasta» son
  días enteros en hora de Madrid: se envían como el primer instante de «Desde»
  y el último de «Hasta» (`madridDay`, que tiene en cuenta los días de 23 y
  25 h). El núcleo devuelve los incidentes activos en algún momento del
  intervalo: empezados antes del final y no cerrados antes del inicio. Un
  intervalo al revés no se pide: se avisa junto a las fechas.
- **Orden y páginas** en el núcleo: páginas de 20, 50 o 100, con el total, y
  el orden con `sort` (`campo,asc|desc`). Por defecto, la gravedad más alta
  primero (`severity,desc`), que el núcleo compara por la posición del nivel
  en la escala de su tipo. Las cabeceras ordenan por gravedad, municipio,
  estado, detecciones, recursos asignados, última detección y cierre; Origen
  no, porque el núcleo no ordena por él (para eso está el filtro).
- **Dirección:** filtros, orden y página van en la URL
  (`?status=CLOSED&zone=39014&sort=closedAt&direction=desc&page=2&size=50`),
  así que siguen al volver del detalle. Cambiar un filtro o el orden vuelve a
  la primera página.
- Recarga cada 30 s la misma página; si falla, sigue lo último que llegó.
- Vacíos: «No hay incidentes», «Ningún incidente coincide con los filtros»
  (con «Quitar filtros») y, si la página de la URL ya no existe, «Ir a la
  primera página».

### Recursos

En [`features/resources`](src/app/features/resources): código, nombre, tipo
(nombre del catálogo), aéreo, municipio del parque y estado.

- **Estado**, que se deduce en la consola: «Disponible», «Asignado a» con el
  título del incidente y enlace a su detalle, o «Fuera de servicio» (no
  disponible y sin incidente: se dio de alta sin marcar «Disponible»). El
  núcleo los mezcla en `available=false`; la consola los separa por
  `assignedIncidentId`. Los títulos salen de los incidentes abiertos, que son
  los únicos con recursos. Cada estado lleva texto y una marca de distinta
  forma, no solo color.
- **Filtros** en la URL (`?type=…&zone=…&availability=available|assigned|outOfService`).
  Tipo y municipio los aplica el núcleo; la disponibilidad, la consola, para
  poder contar arriba el total, los disponibles, los asignados y, si hay, los
  fuera de servicio de lo que dejan el tipo y el municipio.
- **Orden y páginas** en la consola, porque el núcleo devuelve la lista
  entera: por defecto por municipio y código; las cabeceras ordenan
  (`?sort=code&direction=desc`), siempre con el código para deshacer empates.
- Recarga cada 30 s, como las demás.
- **Nuevo recurso:** diálogo con Signal Forms (código, nombre, tipo,
  municipio del parque y «Disponible», marcado). Con 201 se cierra, lo dice y
  recarga. Un 409 va junto al código («Ya existe un recurso con el código
  X.»); un 400 de zona o tipo, junto a su campo con un texto de la consola
  (el del núcleo nombra códigos); cualquier otro 400, en el diálogo.

En las dos tablas, cada cabecera ordena en un ciclo de tres pulsaciones:
ascendente, descendente y, la tercera, vuelta al orden por defecto
(`list-sort.ts` en `shared/table`). La flecha y `aria-sort` dicen el orden, sin
texto aparte. Las columnas tienen ancho fijo (`table-layout: fixed`), para que
no se muevan al ordenar ni al cambiar de página: un texto largo se parte en
varias líneas y la fila crece, sin puntos suspensivos.

## Estructura

| Carpeta                   | Contenido                                                                                                            |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `src/app/core`            | Servicios de toda la aplicación: título de la página y reloj                                                         |
| `src/app/core/api`        | Cliente de la API: servicios por área, interceptor de errores y tipos generados (`generated`)                        |
| `src/app/core/catalog`    | Nombres en español de los códigos: catálogo del núcleo y textos de estados y orígenes                                |
| `src/app/layout`          | Barra superior, aviso «El núcleo no está disponible» y página «No encontrado»                                        |
| `src/app/shared`          | Lo reutilizable entre áreas: formatos (`shared/format`), placa de gravedad (`shared/severity`) y mapa (`shared/map`) |
| `src/app/features/<área>` | Pantallas de cada área, con sus rutas                                                                                |
| `src/styles`              | Paletas del tema de Material 3                                                                                       |

Los colores de la marca y la rampa de gravedad están como variables CSS en
[`src/styles.scss`](src/styles.scss) (`--em-ink`, `--em-pine`,
`--em-severity-ochre`…).

### Placa de gravedad

`SeverityPlate` (`shared/severity`) muestra la escala y el número («IGP 2»)
sobre el color de la rampa y, al lado, la descripción del nivel: el color nunca
va solo. El color depende de la posición del nivel dentro de los niveles de su
tipo en el catálogo, no del número: IGP 0–3 e incendio de estructura 1–4 van
los dos de ocre a rojo. Sobre naranja y rojo el texto es blanco y sobre ocre y
ámbar, tinta, para el contraste AA.

## Scripts

| Script                 | Qué hace                                                       |
| ---------------------- | -------------------------------------------------------------- |
| `npm start`            | Servidor de desarrollo en http://localhost:4200, con el proxy  |
| `npm run build`        | Compilación de producción en `dist/emergency-management-front` |
| `npm test`             | Tests con Vitest, en modo watch                                |
| `npm run test:ci`      | Tests una sola vez, con cobertura                              |
| `npm run lint`         | ESLint sobre `src` (TypeScript y plantillas)                   |
| `npm run format`       | Formatea todo el proyecto con Prettier                         |
| `npm run format:check` | Comprueba el formato sin cambiar nada                          |
| `npm run api:types`    | Regenera los tipos de la API a partir del contrato del núcleo  |

ESLint revisa el código y Prettier el formato: `eslint-config-prettier`
desactiva las reglas de ESLint que chocarían con Prettier.

## Capa de datos

### Tipos de la API

Los tipos de `src/app/core/api/generated/api.d.ts` se generan con
[openapi-typescript](https://openapi-ts.dev) a partir del contrato OpenAPI del
núcleo. Nadie los edita a mano: cuando cambia la API del núcleo, se regeneran y
se suben con el cambio.

```bash
# En emergency-management: compila, pasa los tests y deja el contrato en target/openapi
./mvnw verify
# Aquí:
npm run api:types
```

El script lee `../emergency-management/target/openapi/api-docs.json`, el
contrato que deja `mvn verify` del núcleo, en lugar de
http://localhost:8080/v3/api-docs. Así no hace falta levantar Kafka, Neo4j y el
núcleo para generar los tipos, y el contrato es el del código que ha pasado sus
tests, no el de lo que esté arrancado en ese momento. Los dos contratos generan
el mismo fichero: `--alphabetize` ordena las claves, que springdoc no siempre
emite en el mismo orden. Para generarlos desde el núcleo arrancado:

```bash
npx openapi-typescript http://localhost:8080/v3/api-docs --output src/app/core/api/generated/api.d.ts --alphabetize --root-types --root-types-no-schema-prefix --root-types-keep-casing
```

Los tipos generados se suben al repositorio porque el CI no tiene el núcleo, y
quedan fuera de ESLint, Prettier, la cobertura y SonarQube Cloud.
`openapi-typescript` pide TypeScript 5 como dependencia peer; el `overrides`
de `package.json` le hace usar el TypeScript del proyecto.

El contrato no marca qué campos son obligatorios ni cuáles pueden llegar a
`null`, así que en los tipos todos los campos de las respuestas son opcionales.

### Servicios

Uno por área, en `src/app/core/api`. Las lecturas son `httpResource` (signals)
que siguen a sus parámetros; las órdenes, `HttpClient`. Todas las rutas son
relativas (`/api/...`) y pasan por el proxy.

| Servicio             | Lecturas                                                                  | Órdenes                                                                                                       |
| -------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `IncidentsApi`       | `list` (página con filtros), `allIncidents` (todas las páginas), `detail` | `create` (con `confirmNew`), `whenRegistered`, `addDetection`, `assign`, `release`, `changeSeverity`, `close` |
| `RecommendationsApi` | `forIncident` (con `needs`)                                               |                                                                                                               |
| `ResourcesApi`       | `list` (con filtros)                                                      | `create`                                                                                                      |
| `ZonesApi`           | `list`                                                                    |                                                                                                               |
| `CatalogApi`         | `incidentTypes`, `resourceTypes` (a través de `Catalog`)                  |                                                                                                               |

El id de un aviso lo crea la consola (`newId`, un UUID) antes del primer envío
y lo mantiene en los reintentos y en la confirmación: el núcleo no registra dos
veces el mismo id, y `whenRegistered` pregunta por él hasta que existe, porque
el núcleo responde 202 antes de registrarlo.

### Errores

`apiErrorInterceptor` convierte toda respuesta de error del núcleo en un
`ApiError` con un `ApiProblem` tipado:

| Respuesta                   | `kind`            | Quién lo muestra                                           |
| --------------------------- | ----------------- | ---------------------------------------------------------- |
| Sin conexión, 502, 503, 504 | `unavailable`     | Aviso global «El núcleo no está disponible» y «Reintentar» |
| 400                         | `invalid`         | El formulario, con el `detail`                             |
| 404                         | `not-found`       | Quien hizo la petición                                     |
| 409 con `nearbyIncident`    | `nearby-incident` | El diálogo del alta (`reportId` y `nearbyIncident`)        |
| Otro 409 (recurso ocupado…) | `conflict`        | Quien hizo la petición                                     |
| Cualquier otro              | `unexpected`      | Quien hizo la petición                                     |

El 502 y el 504 son los que da el proxy de `npm start` cuando el núcleo no está
arrancado. «Reintentar» vuelve a pedir las lecturas que fallaron.

### Textos

`Catalog` carga una sola vez `GET /api/incident-types` y
`GET /api/resource-types` y da el nombre de un tipo de incidente, el de su
escala, el texto de un nivel («IGP 2» con su descripción) y el nombre de un
tipo de recurso, los niveles de un tipo con el nombre de su regla y si un tipo
de recurso es aéreo. Un código que no está en el catálogo se muestra como «Tipo
desconocido» y se avisa en la consola del navegador. Los textos de los estados
y de los orígenes de un incidente, que no están en el catálogo, están en
[`fixed-labels.ts`](src/app/core/catalog/fixed-labels.ts).

### Formatos

Funciones en `src/app/shared/format/format.ts` y sus pipes: horas en
Europe/Madrid (`madridTime`: «14:05»; `madridDateTime`: «vie 27 nov, 14:53»),
tiempo relativo (`relativeTime`: «hace 5 min», con `Clock.now()` para que se
actualice), kilómetros (`kilometers`: «24,5 km»), minutos (`minutes`:
«28,5 min») y distancias (`formatDistance`: «850 m» por debajo de 1 km y
«1,2 km» desde ahí), con espacio de no separación entre el número y la unidad.
`madridInstant` hace lo contrario: de una fecha y hora de Madrid, como la da un
campo `datetime-local`, al instante que se envía al núcleo.

## Tests

```bash
npm run test:ci
```

Ejecuta los tests con Vitest en Node (jsdom), sin abrir un navegador. El
informe de cobertura queda en `coverage/emergency-management-front`:
`lcov.info` para SonarQube Cloud y `lcov-report/index.html` para verlo en el
navegador. Falla si la cobertura baja del 80 %.

Los datos de ejemplo de los tests están en carpetas `testing/` (por ejemplo,
[`incident-detail/testing`](src/app/features/incidents/incident-detail/testing)),
fuera de la compilación, la cobertura y SonarQube Cloud. Las pruebas de una
pantalla simulan el núcleo con `HttpTestingController` y abren los diálogos
reales de Material.

## Integración continua

- **Build** (`.github/workflows/build.yml`): en cada push a una rama que no sea
  `main` ni `development`. Lint, formato, tests con cobertura y compilación.
- **CI** (`.github/workflows/ci.yml`): en los PR y los push a `main` y
  `development`. Lo mismo y, además, el análisis de SonarQube Cloud, que espera
  al Quality Gate.
