import { createFileReader } from './fileReader.js';
import { createFileWriter } from './fileWriter.js';
import { initializeProgress, updateProgress } from './progress.js';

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
  
  // Leer la primera línea de cada archivo
  for (const { reader, filePath } of readers) {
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
      }
    }
  }
  
  // Loop principal: mientras haya líneas disponibles
  while (currentLines.length > 0) {
    // Encontrar la línea con el TIMESTAMP más pequeño
    let minIndex = 0;
    for (let i = 1; i < currentLines.length; i++) {
      if (compareTimestamps(currentLines[i].timestamp, currentLines[minIndex].timestamp) < 0) {
        minIndex = i;
      }
    }
    
    // Obtener la línea con timestamp mínimo
    const { reader, currentLine } = currentLines[minIndex];
    
    // Escribir la línea al archivo final
    writer.writeLine(currentLine);
    
    // Actualizar progreso (contar bytes de la línea escrita)
    const bytesWritten = Buffer.byteLength(currentLine + '\n', 'utf8');
    updateProgress(bytesWritten, 1);
    
    // Leer la siguiente línea de ese reader
    const nextLine = await reader.readLine();
    
    if (nextLine === null) {
      // Este archivo terminó, cerrar reader y remover del array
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
        reader.close();
        currentLines.splice(minIndex, 1);
      }
    }
  }
  
  // Cerrar el writer
  await writer.close();
}

