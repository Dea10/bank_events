import express from 'express';
import path from 'path';
import fs from 'fs';
import { mergeFiles } from './merge.js';
import { getProgress } from './progress.js';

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

// Endpoint para iniciar el merge
app.post('/merge', async (req, res) => {
  const { files, output } = req.body;
  
  // Si no se especifican archivos, tomar todos los CSV de data/
  let csvFiles;
  if (!files || !Array.isArray(files) || files.length === 0) {
    csvFiles = await getCsvFilesFromDataDir();
    
    if (csvFiles.length === 0) {
      return res.status(400).json({ 
        error: `No se encontraron archivos CSV en ${DATA_DIR}/. Coloca archivos CSV en el directorio data/ o especifica archivos en el campo "files".` 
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
  
  console.log(`Iniciando merge con ${csvFiles.length} archivo(s):`);
  csvFiles.forEach(file => console.log(`  - ${file}`));
  console.log(`Archivo de salida: ${outputFile}\n`);
  
  // Iniciar el merge en background (no esperar a que termine)
  mergeFiles(inputFiles, outputFile)
    .then(() => {
      console.log(`\n✓ Merge completado. Archivo de salida: ${outputFile}`);
    })
    .catch((error) => {
      console.error('✗ Error durante el merge:', error);
    });
  
  res.json({ 
    message: 'Merge iniciado',
    filesCount: csvFiles.length,
    inputFiles: inputFiles,
    outputFile: outputFile
  });
});

// Endpoint para consultar el progreso
app.get('/progress', (req, res) => {
  const progress = getProgress();
  res.json(progress);
});

// Iniciar servidor
app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
  console.log('Endpoints disponibles:');
  console.log(`  POST http://localhost:${PORT}/merge`);
  console.log(`  GET  http://localhost:${PORT}/progress`);
  console.log('');
  console.log('Para iniciar el merge, llama al endpoint POST /merge');
  console.log('Si no especificas archivos, se tomarán automáticamente todos los CSV de data/');
});

