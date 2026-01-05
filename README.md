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
│   │   ├── progress.js          # Estado compartido y cálculo de progreso
│   │   └── checkpoint.js        # Gestión de checkpoints (guardar/cargar/eliminar)
│   ├── utils/
│   │   ├── fileReader.js        # Lectura línea por línea de archivos CSV
│   │   ├── fileWriter.js        # Escritura al archivo final
│   │   ├── outputValidator.js   # Validación de archivos de salida parciales
│   │   └── logger.js            # Sistema de logging robusto
│   ├── middleware/
│   │   └── errorHandler.js       # Middleware de manejo de errores centralizado
│   └── app.js                    # Configuración de Express (middleware, rutas)
├── data/                         # Archivos CSV de entrada (banco1.csv, banco2.csv, etc.)
├── output/                       # Archivo CSV de salida (merged.csv)
├── logs/                         # Archivos de log (merge-YYYY-MM-DD.log)
├── checkpoints/                  # Archivos de checkpoint (checkpoint-{timestamp}.json)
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
- **CHECKPOINT**: Eventos de guardado/carga/eliminación de checkpoints
- **RESUME**: Eventos de reanudación del proceso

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

## Sistema de Checkpoints y Resume

La aplicación incluye un sistema robusto de checkpoints que permite reanudar el proceso de merge desde el punto donde falló, evitando tener que procesar todo desde el inicio.

### ¿Qué es un Checkpoint?

Un checkpoint es un punto de guardado que almacena el estado del proceso de merge en un momento específico, incluyendo:
- **Posición de bytes leídos** para cada archivo de entrada
- **Posición de bytes escritos** en el archivo de salida
- **Número de registros escritos**
- **Timestamp** del checkpoint

### ¿Cómo Funciona el Tracking Basado en Bytes?

El sistema utiliza tracking basado en bytes para determinar exactamente dónde se quedó el proceso:

1. **Archivos de entrada**: Se rastrea cuántos bytes se han leído de cada archivo CSV
2. **Archivo de salida**: Se rastrea cuántos bytes se han escrito al archivo final
3. **Resume**: Al reanudar, los archivos se abren desde las posiciones de byte guardadas

**Ventajas del tracking por bytes:**
- Precisión: Permite reanudar exactamente donde se quedó, incluso si el formato CSV cambia ligeramente
- Eficiencia: No necesita procesar líneas ya escritas
- Confiabilidad: Funciona incluso si el proceso falla a mitad de escribir una línea

### Habilitar Checkpoints

Los checkpoints están **habilitados por defecto** en todos los merges. Esto significa que el sistema guardará automáticamente el progreso cada 1000 registros sin necesidad de especificar ningún parámetro.

#### 1. Uso por Defecto (Checkpoints Habilitados)

Simplemente llama al endpoint sin parámetros adicionales:

```bash
curl -X POST "http://localhost:3000/merge" \
  -H "Content-Type: application/json" \
  -d '{
    "files": ["banco1.csv", "banco2.csv"],
    "output": "resultado.csv"
  }'
```

Los checkpoints se guardan automáticamente cada 1000 registros.

#### 2. Deshabilitar Checkpoints

Si necesitas deshabilitar los checkpoints (por ejemplo, para mejorar el rendimiento en merges pequeños):

```bash
curl -X POST "http://localhost:3000/merge?checkpoints=false" \
  -H "Content-Type: application/json" \
  -d '{
    "files": ["banco1.csv", "banco2.csv"],
    "output": "resultado.csv"
  }'
```

#### 3. Resume desde Checkpoint

Reanuda el merge desde el último checkpoint guardado:

```bash
curl -X POST "http://localhost:3000/merge?resume=true" \
  -H "Content-Type: application/json" \
  -d '{
    "files": ["banco1.csv", "banco2.csv"],
    "output": "resultado.csv"
  }'
```

Cuando `resume=true`, los checkpoints se habilitan automáticamente (incluso si se especifica `checkpoints=false`).

### Ubicación de Checkpoints

Los checkpoints se guardan en el directorio `checkpoints/` con el formato:
```
checkpoints/{outputFileName}-{YYYY-MM-DD}.checkpoint.json
```

Ejemplo: `checkpoints/merged-2025-01-15.checkpoint.json`

**Nota importante**: Se guarda un único archivo de checkpoint por día. Cada vez que se guarda un nuevo checkpoint, se sobrescribe el archivo del día actual. Esto evita la acumulación excesiva de archivos de checkpoint.

### Formato del Checkpoint

```json
{
  "timestamp": "2025-01-15T10:30:45.123Z",
  "outputFile": "output/merged.csv",
  "inputFiles": [
    {
      "filePath": "data/banco1.csv",
      "bytesRead": 12345,
      "completed": false
    },
    {
      "filePath": "data/banco2.csv",
      "bytesRead": 67890,
      "completed": true
    }
  ],
  "bytesWritten": 50000,
  "recordsWritten": 1000
}
```

### Escenarios de Uso

#### Escenario 1: Fallo y Resume Automático

1. El merge falla a mitad de proceso
2. Se guarda automáticamente un checkpoint de emergencia
3. El error se registra en los logs con el punto de fallo
4. Al llamar `/merge?resume=true`, el sistema:
   - Carga el último checkpoint
   - Valida el archivo de salida parcial
   - Reanuda desde las posiciones guardadas
   - Continúa escribiendo en modo append

**Ejemplo de log:**
```
[2025-01-15 10:30:45] [ERROR] [FILE_READ] Error reading line - File: "data/banco1.csv", Line: 500, BytesRead: 12345
[2025-01-15 10:30:45] [ERROR] [CHECKPOINT] Emergency checkpoint saved after read error - OutputFile: "output/merged.csv", RecordsWritten: 1000, BytesRead: 12345
[2025-01-15 10:35:00] [INFO] [RESUME] Attempting to resume from checkpoint - OutputFile: "output/merged.csv"
[2025-01-15 10:35:00] [INFO] [RESUME] Output file validated, resuming from checkpoint - RecordsWritten: 1000, BytesWritten: 50000
[2025-01-15 10:35:00] [INFO] [RESUME] Merge completed after resume - InitialRecords: 1000, FinalRecords: 5000, RecordsAdded: 4000
```

**Nota**: Los checkpoints se guardan automáticamente cada 1000 registros durante el merge normal, y también se guardan automáticamente cuando ocurre un error (checkpoint de emergencia).

#### Escenario 2: Resume Manual

Si el sistema no puede reanudar automáticamente (por ejemplo, archivo corrupto), puedes hacerlo manualmente:

1. El merge falla y se guarda checkpoint
2. El sistema detecta que el archivo de salida está corrupto o inválido
3. Se elimina el archivo corrupto
4. Al llamar `/merge?resume=true`, el sistema:
   - Carga el checkpoint
   - Detecta que el archivo no existe o es inválido
   - Inicia desde el principio pero usando las posiciones de byte guardadas para los archivos de entrada

### Validación del Archivo de Salida

Cuando se reanuda desde un checkpoint, el sistema valida el archivo de salida parcial:

1. **Verifica existencia**: El archivo debe existir
2. **Verifica legibilidad**: El archivo debe ser legible
3. **Valida formato CSV**: Verifica que tenga formato CSV válido
4. **Compara conteo de líneas**: Compara el número de líneas con el checkpoint (con tolerancia del 1%)

Si la validación falla:
- El archivo se elimina automáticamente
- El merge se reinicia desde el principio
- Se registra en los logs la razón del fallo

### Limpieza de Checkpoints

Los checkpoints se eliminan automáticamente cuando:
- El merge se completa exitosamente
- Se inicia un nuevo merge sin resume

Los checkpoints antiguos pueden eliminarse manualmente del directorio `checkpoints/`.

### Logging de Checkpoints y Resume

El sistema registra todos los eventos relacionados con checkpoints:

- **CHECKPOINT**: Eventos de guardado/carga/eliminación de checkpoints
- **RESUME**: Eventos de reanudación del proceso

**Ejemplos de logs:**
```
[2025-01-15 10:30:45] [INFO] [CHECKPOINT] Checkpoint saved - Path: "checkpoints/merged-2025-01-15.checkpoint.json", Records: 1000, BytesWritten: 50000
[2025-01-15 10:35:00] [INFO] [CHECKPOINT] Checkpoint loaded - Path: "checkpoints/merged-2025-01-15.checkpoint.json", Records: 1000, BytesWritten: 50000
[2025-01-15 10:35:00] [INFO] [RESUME] Output file validated, resuming from checkpoint - RecordsWritten: 1000, BytesWritten: 50000
[2025-01-15 10:40:00] [INFO] [CHECKPOINT] Checkpoints cleaned up after successful merge
```

### Configuración

La configuración de checkpoints se encuentra en `src/config/constants.js`:

```javascript
{
  CHECKPOINT_DIR: 'checkpoints',      // Directorio donde se guardan los checkpoints
  CHECKPOINT_INTERVAL: 1000           // Número de registros entre checkpoints
}
```

### Comportamiento por Defecto

Los checkpoints están habilitados por defecto para todos los merges, proporcionando protección automática contra fallos. Si necesitas deshabilitarlos por razones de rendimiento o espacio, puedes usar el parámetro `?checkpoints=false`.

**Nota**: El sistema mantiene compatibilidad completa con la API anterior. Todos los endpoints funcionan igual que antes, pero ahora con protección automática de checkpoints.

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
- ✅ Servicio de checkpoints (guardar, cargar, eliminar checkpoints)
- ✅ Sistema de logging (escritura, formato, manejo de errores)
- ✅ Lectura de archivos (línea por línea, manejo de headers, byte tracking, resume)
- ✅ Escritura de archivos (escritura, cierre de streams, append mode, byte tracking)
- ✅ Validación de archivos de salida (validación de CSV parcial)
- ✅ Merge completo (ordenamiento, selección de mínimo, manejo de errores, checkpoints, resume)
- ✅ Controladores (endpoints REST, resume functionality)
- ✅ Rutas (montaje y middleware)
