# emergency-management-front

Consola web del operador del 112 para la gestión de emergencias en Cantabria.
Muestra la situación, los incidentes y los recursos, y permite dar de alta
avisos. Solo habla con la API REST del núcleo
([emergency-management](https://github.com/ivansanca/emergency-management-back)),
nunca directamente con Kafka ni con Neo4j.

Por ahora tiene la barra superior, las rutas con una página provisional en
cada una y la capa de datos que usarán las pantallas.

## Tecnologías

- Angular 22: componentes standalone, signals y sin zone.js
- Angular Material con un tema propio de Material 3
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

## Pantallas

| Ruta                | Pantalla                               |
| ------------------- | -------------------------------------- |
| `/situacion`        | Situación (inicio; `/` redirige aquí)  |
| `/incidentes`       | Lista de incidentes                    |
| `/incidentes/nuevo` | Alta de un aviso (botón «Nuevo aviso») |
| `/incidentes/:id`   | Detalle de un incidente                |
| `/recursos`         | Recursos                               |
| Cualquier otra      | «Página no encontrada»                 |

Cada área (`situation`, `incidents`, `resources`) se carga de forma perezosa,
en su propio fichero JavaScript.

## Estructura

| Carpeta                   | Contenido                                                                                          |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| `src/app/core`            | Servicios de toda la aplicación: título de la página y reloj                                       |
| `src/app/core/api`        | Cliente de la API: servicios por área, interceptor de errores y tipos generados (`generated`)      |
| `src/app/core/catalog`    | Nombres en español de los códigos: catálogo del núcleo y textos de estados y orígenes              |
| `src/app/layout`          | Barra superior, aviso «El núcleo no está disponible» y página «No encontrado»                      |
| `src/app/shared`          | Lo reutilizable entre áreas: formatos de horas, tiempos, distancias y duraciones (`shared/format`) |
| `src/app/features/<área>` | Pantallas de cada área, con sus rutas                                                              |
| `src/styles`              | Paletas del tema de Material 3                                                                     |

Los colores de la marca y la rampa de gravedad están como variables CSS en
[`src/styles.scss`](src/styles.scss) (`--em-ink`, `--em-pine`,
`--em-severity-ochre`…).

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

| Servicio             | Lecturas                                                 | Órdenes                                                                                            |
| -------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `IncidentsApi`       | `list` (página con filtros), `detail`                    | `create` (con `confirmNew`), `whenRegistered`, `addDetection`, `assign`, `changeSeverity`, `close` |
| `RecommendationsApi` | `forIncident` (con `needs`)                              |                                                                                                    |
| `ResourcesApi`       | `list` (con filtros)                                     | `create`                                                                                           |
| `ZonesApi`           | `list`                                                   |                                                                                                    |
| `CatalogApi`         | `incidentTypes`, `resourceTypes` (a través de `Catalog`) |                                                                                                    |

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
tipo de recurso. Un código que no está en el catálogo se muestra como «Tipo
desconocido» y se avisa en la consola del navegador. Los textos de los estados
y de los orígenes de un incidente, que no están en el catálogo, están en
[`fixed-labels.ts`](src/app/core/catalog/fixed-labels.ts).

### Formatos

Funciones en `src/app/shared/format/format.ts` y sus pipes: horas en
Europe/Madrid (`madridTime`: «14:05»; `madridDateTime`: «vie 27 nov, 14:53»),
tiempo relativo (`relativeTime`: «hace 5 min», con `Clock.now()` para que se
actualice), kilómetros (`kilometers`: «24,5 km») y minutos (`minutes`:
«28,5 min»), con espacio de no separación entre el número y la unidad.

## Tests

```bash
npm run test:ci
```

Ejecuta los tests con Vitest en Node (jsdom), sin abrir un navegador. El
informe de cobertura queda en `coverage/emergency-management-front`:
`lcov.info` para SonarQube Cloud y `lcov-report/index.html` para verlo en el
navegador. Falla si la cobertura baja del 80 %.

## Integración continua

- **Build** (`.github/workflows/build.yml`): en cada push a una rama que no sea
  `main` ni `development`. Lint, formato, tests con cobertura y compilación.
- **CI** (`.github/workflows/ci.yml`): en los PR y los push a `main` y
  `development`. Lo mismo y, además, el análisis de SonarQube Cloud, que espera
  al Quality Gate.
