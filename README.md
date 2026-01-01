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
├── data/          # Archivos CSV de entrada (banco1.csv, banco2.csv, etc.)
├── output/        # Archivo CSV de salida (merged.csv)
├── index.js       # Servidor Express con endpoints REST
├── merge.js       # Lógica de merge incremental tipo k-way merge
├── fileReader.js  # Lectura línea por línea de archivos CSV
├── fileWriter.js  # Escritura al archivo final
└── progress.js    # Estado compartido y cálculo de progreso
```

## Características

- Merge incremental: solo mantiene una línea en memoria por archivo
- Progreso basado en tamaño de archivos
- Servidor Express concurrente que permite consultar progreso mientras se ejecuta el merge
- Los archivos CSV deben estar ordenados por TIMESTAMP (primer campo)

