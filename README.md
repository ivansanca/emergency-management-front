# emergency-management-front

Consola web del operador del 112 para la gestión de emergencias en Cantabria.
Muestra la situación, los incidentes y los recursos, y permite dar de alta
avisos. Solo habla con la API REST del núcleo
([emergency-management](https://github.com/ivansanca/emergency-management-back)),
nunca directamente con Kafka ni con Neo4j.

Por ahora es el esqueleto: la barra superior, las rutas y una página
provisional en cada una.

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

| Carpeta                   | Contenido                                                                                             |
| ------------------------- | ----------------------------------------------------------------------------------------------------- |
| `src/app/core`            | Servicios de toda la aplicación: título de la página; más adelante, cliente de la API e interceptores |
| `src/app/layout`          | Barra superior y página «No encontrado»                                                               |
| `src/app/shared`          | Componentes reutilizables entre áreas (se crea con el primero)                                        |
| `src/app/features/<área>` | Pantallas de cada área, con sus rutas                                                                 |
| `src/styles`              | Paletas del tema de Material 3                                                                        |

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

ESLint revisa el código y Prettier el formato: `eslint-config-prettier`
desactiva las reglas de ESLint que chocarían con Prettier.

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
