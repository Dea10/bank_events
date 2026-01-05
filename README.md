# Merge CSV Bancos

Aplicación Node.js para realizar merge incremental de múltiples archivos CSV de bancos ordenados por TIMESTAMP.

## Instalación

```bash
npm install
```

## Uso

1. Colocar los archivos CSV de bancos en la carpeta `data/`:
```bash
data/
  ├── banco1.csv
  ├── banco2.csv
  └── ...
```

2. Iniciar el servidor:
```bash
npm start
```

3. Llamar al endpoint `/merge` para iniciar el merge:
```bash
curl -X POST http://localhost:3000/merge
```

Si no especificas archivos en el body, automáticamente tomará todos los archivos `.csv` del directorio `data/` y guardará el resultado en `output/merged.csv`.

También puedes especificar archivos y salida personalizados:
```bash
curl -X POST http://localhost:3000/merge \
  -H "Content-Type: application/json" \
  -d '{
    "files": ["banco1.csv", "banco2.csv"],
    "output": "resultado.csv"
  }'
```

4. Consultar el progreso mientras se ejecuta el merge:
```bash
curl http://localhost:3000/progress
```

3. Consultar el progreso:
```bash
curl http://localhost:3000/progress
```

Respuesta:
```json
{
  "percentage": 45,
  "recordsWritten": 1234
}
```

## Estructura de directorios

```
banks/
├── src/
│   ├── config/
│   │   └── constants.js          # Configuración centralizada (PORT, directorios)
│   ├── routes/
│   │   ├── index.js              # Router principal que monta todas las rutas
│   │   ├── merge.routes.js       # Rutas relacionadas con merge
│   │   └── progress.routes.js    # Rutas relacionadas con progreso
│   ├── controllers/
│   │   ├── merge.controller.js   # Controlador para operaciones de merge
│   │   └── progress.controller.js # Controlador para operaciones de progreso
│   ├── services/
│   │   ├── fileService.js        # Servicio para operaciones con archivos
│   │   ├── merge.js             # Lógica de merge incremental tipo k-way merge
│   │   └── progress.js          # Estado compartido y cálculo de progreso
│   ├── utils/
│   │   ├── fileReader.js        # Lectura línea por línea de archivos CSV
│   │   ├── fileWriter.js        # Escritura al archivo final
│   │   └── logger.js            # Sistema de logging robusto
│   ├── middleware/
│   │   └── errorHandler.js       # Middleware de manejo de errores centralizado
│   └── app.js                    # Configuración de Express (middleware, rutas)
├── data/                         # Archivos CSV de entrada (banco1.csv, banco2.csv, etc.)
├── output/                       # Archivo CSV de salida (merged.csv)
├── logs/                         # Archivos de log (merge-YYYY-MM-DD.log)
├── docs/
│   └── swagger.js                # Configuración Swagger
└── index.js                      # Punto de entrada (solo inicia servidor)
```

## Características

- Merge incremental: solo mantiene una línea en memoria por archivo
- Progreso basado en tamaño de archivos
- Servidor Express concurrente que permite consultar progreso mientras se ejecuta el merge
- Los archivos CSV deben estar ordenados por TIMESTAMP (primer campo)
- Sistema de logging robusto que no bloquea el proceso principal
- Arquitectura modular siguiendo buenas prácticas de Express.js:
  - Separación de responsabilidades (rutas, controladores, servicios)
  - Middleware centralizado para manejo de errores
  - Configuración centralizada
  - Estructura escalable y mantenible

## Sistema de Logging

La aplicación incluye un sistema de logging completo que registra todos los eventos importantes del proceso de merge.

### Ubicación de los logs

Los archivos de log se guardan en el directorio `logs/` con el formato:
```
logs/merge-YYYY-MM-DD.log
```

Ejemplo: `logs/merge-2025-01-15.log`

### Formato de logs

Cada línea de log sigue el formato:
```
[TIMESTAMP] [LEVEL] [CONTEXT] Message - Metadata
```

**Ejemplo:**
```
[2025-01-15 10:30:45] [INFO] [MERGE] Starting merge - Files: ["data/banco1.csv", "data/banco2.csv"], Output: "output/merged.csv"
[2025-01-15 10:30:45] [INFO] [FILE_READ] Starting file read - File: "data/banco1.csv"
[2025-01-15 10:30:46] [ERROR] [FILE_READ] Error reading line - File: "data/banco1.csv", Line: 5, Content: "2025-12-31T10:00:00Z,Banco1,Transfer,Transfer 1", Error: "ENOENT: no such file"
[2025-01-15 10:35:20] [INFO] [API] Progress query - Percentage: 45%, Records: 1234
[2025-01-15 10:40:00] [INFO] [MERGE] Merge completed - Records written: 5000, File: "output/merged.csv"
```

### Niveles de log

- **INFO**: Eventos informativos normales (inicio/fin de procesos, consultas de progreso)
- **ERROR**: Errores que ocurren durante la ejecución (errores de lectura/escritura, errores de endpoints)
- **WARN**: Advertencias (líneas sin timestamp válido)

### Contextos de log

- **MERGE**: Eventos del proceso de merge general
- **FILE_READ**: Eventos de lectura de archivos
- **FILE_WRITE**: Eventos de escritura de archivos
- **API**: Eventos de los endpoints REST
- **SERVER**: Eventos del servidor Express

### Eventos registrados

El sistema registra automáticamente:

1. **Inicio de proceso general**: Cuando comienza el merge con lista de archivos y salida
2. **Inicio de lectura por archivo**: Cuando se abre cada archivo CSV para lectura
3. **Finalización de lectura por archivo**: Cuando se completa la lectura de un archivo
4. **Errores de lectura**: Con archivo, número de línea y contenido que falló
5. **Errores de escritura**: Con archivo y línea que falló
6. **Finalización de escritura**: Cuando se completa la escritura del archivo final
7. **Finalización del proceso**: Con estadísticas de registros escritos
8. **Consulta de progreso**: Cada vez que se consulta el endpoint `/progress`
9. **Inicio de merge desde API**: Cuando se llama al endpoint `/merge`
10. **Errores en endpoints**: Errores que ocurren en los endpoints REST
11. **Inicio de servidor**: Cuando el servidor Express se inicia

### Características de seguridad

- **No bloqueante**: Si el sistema de logging falla, el proceso principal continúa funcionando normalmente
- **Fallback automático**: Si no se puede escribir al archivo, los logs se muestran en consola
- **Manejo de errores robusto**: Todos los métodos de logging están protegidos con try-catch interno
- **Rotación diaria**: Los logs se organizan por fecha para facilitar el análisis

## Testing

La aplicación incluye una suite completa de tests unitarios e integración usando Vitest.

### Ejecutar Tests

```bash
# Ejecutar todos los tests
npm test

# Modo watch (re-ejecuta tests al cambiar archivos)
npm run test:watch

# UI interactiva de tests
npm run test:ui

# Generar reporte de cobertura
npm run test:coverage
```

### Estructura de Tests

```
tests/
├── unit/
│   ├── helpers/
│   │   └── csvHelpers.test.js      # Tests de funciones helper (extractTimestamp, compareTimestamps)
│   ├── services/
│   │   ├── merge.test.js           # Tests del servicio de merge
│   │   ├── progress.test.js        # Tests del servicio de progreso
│   │   └── fileService.test.js     # Tests del servicio de archivos
│   └── utils/
│       ├── fileReader.test.js      # Tests del reader de archivos
│       ├── fileWriter.test.js      # Tests del writer de archivos
│       └── logger.test.js         # Tests del sistema de logging
└── integration/
    ├── controllers/
    │   ├── merge.controller.test.js    # Tests del controlador de merge
    │   └── progress.controller.test.js  # Tests del controlador de progreso
    └── routes/
        ├── merge.routes.test.js         # Tests de rutas de merge
        └── progress.routes.test.js      # Tests de rutas de progreso
```

### Estrategia de Testing

- **Enfoque**: Black-box testing (verificar comportamiento, no implementación)
- **Cobertura**: Tests unitarios para todas las funciones críticas
- **Mocks**: Uso de `memfs` para filesystem y `vi.mock()` para dependencias
- **Herramientas**: Vitest para tests unitarios, Supertest para tests de integración

### Cobertura de Tests

Los tests cubren:
- ✅ Funciones helper (extracción y comparación de timestamps)
- ✅ Servicio de progreso (inicialización, actualización, cálculo)
- ✅ Servicio de archivos (lectura de directorio)
- ✅ Sistema de logging (escritura, formato, manejo de errores)
- ✅ Lectura de archivos (línea por línea, manejo de headers)
- ✅ Escritura de archivos (escritura, cierre de streams)
- ✅ Merge completo (ordenamiento, selección de mínimo, manejo de errores)
- ✅ Controladores (endpoints REST)
- ✅ Rutas (montaje y middleware)
