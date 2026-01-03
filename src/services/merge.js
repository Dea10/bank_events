import { createFileReader } from '../utils/fileReader.js';
import { createFileWriter } from '../utils/fileWriter.js';
import { initializeProgress, updateProgress, getProgress } from './progress.js';
import { info, error, warn } from '../utils/logger.js';

/**
 * Extrae el TIMESTAMP de una línea CSV
 * @param {string} line - Línea CSV
 * @returns {string|null} El TIMESTAMP o null si no se puede extraer
 */
function extractTimestamp(line) {
  if (!line) return null;
  const parts = line.split(',');
  return parts[0] ? parts[0].trim() : null;
}

/**
 * Compara dos timestamps (formato ISO 8601)
 * @param {string} timestamp1 
 * @param {string} timestamp2 
 * @returns {number} Negativo si timestamp1 < timestamp2, positivo si >, 0 si igual
 */
function compareTimestamps(timestamp1, timestamp2) {
  // Comparación lexicográfica funciona bien con formato ISO 8601
  if (timestamp1 < timestamp2) return -1;
  if (timestamp1 > timestamp2) return 1;
  return 0;
}

/**
 * Realiza el merge incremental de múltiples archivos CSV ordenados por TIMESTAMP
 * @param {string[]} inputFiles - Array de rutas de archivos CSV de entrada
 * @param {string} outputFile - Ruta del archivo CSV de salida
 */
export async function mergeFiles(inputFiles, outputFile) {
  // Log de inicio de proceso general
  info('MERGE', 'Starting merge', {
    Files: inputFiles,
    Output: outputFile
  });
  
  // Inicializar progreso calculando tamaño total
  await initializeProgress(inputFiles);
  
  // Crear readers para todos los archivos
  const readers = inputFiles.map(filePath => ({
    reader: createFileReader(filePath),
    filePath
  }));
  
  // Crear writer para el archivo de salida
  const writer = createFileWriter(outputFile);
  
  // Array para mantener la línea actual de cada archivo
  const currentLines = [];
  
  // Contador de líneas procesadas por archivo
  const linesProcessedByFile = new Map();
  
  // Leer la primera línea de cada archivo
  for (const { reader, filePath } of readers) {
    try {
      // Log de inicio de lectura por archivo
      info('FILE_READ', 'Starting file read', { File: filePath });
      linesProcessedByFile.set(filePath, 0);
      
      const line = await reader.readLine();
      if (line !== null) {
        const timestamp = extractTimestamp(line);
        if (timestamp) {
          currentLines.push({
            reader,
            filePath,
            currentLine: line,
            timestamp
          });
          linesProcessedByFile.set(filePath, 1);
        } else {
          // Log de línea sin timestamp válido
          warn('MERGE', 'Line without valid timestamp', {
            File: filePath,
            Line: line
          });
        }
      }
    } catch (err) {
      // Log de error al leer línea inicial
      error('FILE_READ', 'Error reading initial line', err, {
        File: filePath
      });
    }
  }
  
  // Loop principal: mientras haya líneas disponibles
  let totalRecordsWritten = 0;
  while (currentLines.length > 0) {
    // Encontrar la línea con el TIMESTAMP más pequeño
    let minIndex = 0;
    for (let i = 1; i < currentLines.length; i++) {
      if (compareTimestamps(currentLines[i].timestamp, currentLines[minIndex].timestamp) < 0) {
        minIndex = i;
      }
    }
    
    // Obtener la línea con timestamp mínimo
    const { reader, currentLine, filePath } = currentLines[minIndex];
    
    try {
      // Escribir la línea al archivo final
      writer.writeLine(currentLine);
      
      // Actualizar progreso (contar bytes de la línea escrita)
      const bytesWritten = Buffer.byteLength(currentLine + '\n', 'utf8');
      updateProgress(bytesWritten, 1);
      totalRecordsWritten++;
      
      // Incrementar contador de líneas procesadas para este archivo
      const currentCount = linesProcessedByFile.get(filePath) || 0;
      linesProcessedByFile.set(filePath, currentCount + 1);
    } catch (err) {
      // Log de error al escribir línea
      error('FILE_WRITE', 'Error writing line', err, {
        File: outputFile,
        Line: currentLine
      });
    }
    
    // Leer la siguiente línea de ese reader
    let nextLine = null;
    try {
      nextLine = await reader.readLine();
    } catch (err) {
      // Log de error al leer línea
      const lineNumber = linesProcessedByFile.get(filePath) || 0;
      error('FILE_READ', 'Error reading line', err, {
        File: filePath,
        Line: lineNumber + 1,
        Content: currentLine
      });
      // Si falla la lectura, cerrar este reader
      reader.close();
      currentLines.splice(minIndex, 1);
      continue;
    }
    
    if (nextLine === null) {
      // Este archivo terminó, cerrar reader y remover del array
      const linesProcessed = linesProcessedByFile.get(filePath) || 0;
      info('FILE_READ', 'File read completed', {
        File: filePath,
        'Lines processed': linesProcessed
      });
      reader.close();
      currentLines.splice(minIndex, 1);
    } else {
      // Actualizar la línea actual con la nueva línea leída
      const nextTimestamp = extractTimestamp(nextLine);
      if (nextTimestamp) {
        currentLines[minIndex].currentLine = nextLine;
        currentLines[minIndex].timestamp = nextTimestamp;
      } else {
        // Si no se puede extraer timestamp, cerrar este reader
        warn('MERGE', 'Line without valid timestamp', {
          File: filePath,
          Line: nextLine
        });
        const linesProcessed = linesProcessedByFile.get(filePath) || 0;
        info('FILE_READ', 'File read completed', {
          File: filePath,
          'Lines processed': linesProcessed
        });
        reader.close();
        currentLines.splice(minIndex, 1);
      }
    }
  }
  
  // Cerrar el writer
  try {
    await writer.close();
    info('FILE_WRITE', 'File write completed', {
      File: outputFile,
      'Total lines': totalRecordsWritten
    });
  } catch (err) {
    error('FILE_WRITE', 'Error closing writer', err, {
      File: outputFile
    });
  }
  
  // Log de finalización del proceso general
  const progress = getProgress();
  info('MERGE', 'Merge completed', {
    'Records written': totalRecordsWritten,
    File: outputFile,
    'Final percentage': `${progress.percentage}%`
  });
}

