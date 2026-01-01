import express from 'express';
import path from 'path';
import fs from 'fs';
import { mergeFiles } from './merge.js';
import { getProgress } from './progress.js';
import { setupSwagger } from './docs/swagger.js';
import { info, error } from './logger.js';

const app = express();
const PORT = 3000;

// Directorios para archivos de entrada y salida
const DATA_DIR = 'data';
const OUTPUT_DIR = 'output';
const DEFAULT_OUTPUT = 'merged.csv';

/**
 * Lee todos los archivos CSV del directorio data/
 * @returns {Promise<string[]>} Array de nombres de archivos CSV
 */
async function getCsvFilesFromDataDir() {
  try {
    const files = await fs.promises.readdir(DATA_DIR);
    // Filtrar solo archivos CSV (que terminen en .csv)
    return files.filter(file => file.toLowerCase().endsWith('.csv'));
  } catch (error) {
    console.error(`Error leyendo directorio ${DATA_DIR}:`, error.message);
    return [];
  }
}

// Middleware para parsear JSON
app.use(express.json());

/**
 * @swagger
 * /merge:
 *   post:
 *     summary: Inicia el proceso de merge de archivos CSV
 *     description: |
 *       Fusiona múltiples archivos CSV ordenados por TIMESTAMP en un solo archivo.
 *       Si no se especifican archivos, toma automáticamente todos los CSV del directorio data/.
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               files:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: Array de nombres de archivos CSV (opcional, si no se especifica toma todos de data/)
 *                 example: ["banco1.csv", "banco2.csv"]
 *               output:
 *                 type: string
 *                 description: Nombre del archivo de salida (opcional, por defecto merged.csv)
 *                 example: "merged.csv"
 *     responses:
 *       200:
 *         description: Merge iniciado exitosamente
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: "Merge iniciado"
 *                 filesCount:
 *                   type: number
 *                   example: 2
 *                 inputFiles:
 *                   type: array
 *                   items:
 *                     type: string
 *                 outputFile:
 *                   type: string
 *       400:
 *         description: Error en la solicitud (no se encontraron archivos CSV)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 */
// Endpoint para iniciar el merge
app.post('/merge', async (req, res) => {
  try {
    const { files, output } = req.body;
    
    // Si no se especifican archivos, tomar todos los CSV de data/
    let csvFiles;
    if (!files || !Array.isArray(files) || files.length === 0) {
      csvFiles = await getCsvFilesFromDataDir();
      
      if (csvFiles.length === 0) {
        const errorMsg = `No se encontraron archivos CSV en ${DATA_DIR}/. Coloca archivos CSV en el directorio data/ o especifica archivos en el campo "files".`;
        error('API', 'Error in endpoint /merge', new Error(errorMsg), {
          route: '/merge',
          statusCode: 400
        });
        return res.status(400).json({ 
          error: errorMsg
        });
      }
    } else {
      csvFiles = files;
    }
    
    // Si no se especifica output, usar el valor por defecto
    const outputFileName = output || DEFAULT_OUTPUT;
    
    // Agregar prefijo data/ a los archivos de entrada
    const inputFiles = csvFiles.map(file => path.join(DATA_DIR, file));
    
    // Agregar prefijo output/ al archivo de salida
    const outputFile = path.join(OUTPUT_DIR, outputFileName);
    
    // Log de inicio de merge desde API
    info('API', 'Merge started via endpoint', {
      Files: csvFiles,
      Output: outputFile
    });
    
    console.log(`Iniciando merge con ${csvFiles.length} archivo(s):`);
    csvFiles.forEach(file => console.log(`  - ${file}`));
    console.log(`Archivo de salida: ${outputFile}\n`);
    
    // Iniciar el merge en background (no esperar a que termine)
    mergeFiles(inputFiles, outputFile)
      .then(() => {
        console.log(`\n✓ Merge completado. Archivo de salida: ${outputFile}`);
      })
      .catch((err) => {
        error('API', 'Error during merge execution', err, {
          route: '/merge',
          Files: csvFiles,
          Output: outputFile
        });
        console.error('✗ Error durante el merge:', err);
      });
    
    res.json({ 
      message: 'Merge iniciado',
      filesCount: csvFiles.length,
      inputFiles: inputFiles,
      outputFile: outputFile
    });
  } catch (err) {
    error('API', 'Error in endpoint /merge', err, {
      route: '/merge'
    });
    res.status(500).json({
      error: 'Internal server error'
    });
  }
});

/**
 * @swagger
 * /progress:
 *   get:
 *     summary: Consulta el progreso del merge actual
 *     description: Retorna el porcentaje de progreso y número de registros escritos
 *     responses:
 *       200:
 *         description: Progreso actual del merge
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 percentage:
 *                   type: number
 *                   description: Porcentaje de progreso (0-100)
 *                   example: 45
 *                 recordsWritten:
 *                   type: number
 *                   description: Número de registros escritos hasta el momento
 *                   example: 1234
 */
// Endpoint para consultar el progreso
app.get('/progress', (req, res) => {
  try {
    const progress = getProgress();
    
    // Log de consulta de progreso
    info('API', 'Progress query', {
      Percentage: `${progress.percentage}%`,
      Records: progress.recordsWritten
    });
    
    res.json(progress);
  } catch (err) {
    error('API', 'Error in endpoint /progress', err, {
      route: '/progress'
    });
    res.status(500).json({
      error: 'Internal server error'
    });
  }
});

// Configurar Swagger
setupSwagger(app);

// Iniciar servidor
app.listen(PORT, () => {
  // Log de inicio de servidor
  info('SERVER', 'Server started on port', { Port: PORT });
  
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
  console.log('Endpoints disponibles:');
  console.log(`  POST http://localhost:${PORT}/merge`);
  console.log(`  GET  http://localhost:${PORT}/progress`);
  console.log('');
  console.log('Para iniciar el merge, llama al endpoint POST /merge');
  console.log('Si no especificas archivos, se tomarán automáticamente todos los CSV de data/');
});

