// Estado compartido para el progreso del merge
let totalBytes = 0;
let writtenBytes = 0;
let recordsWritten = 0;

// Estado para tracking de bytes por archivo (solo usado cuando checkpoints están habilitados)
const bytesReadByFile = new Map();

/**
 * Inicializa el progreso calculando el tamaño total de todos los archivos
 * @param {string[]} filePaths - Array de rutas de archivos CSV
 */
export async function initializeProgress(filePaths) {
  const fs = await import('fs');
  const { promisify } = await import('util');
  const stat = promisify(fs.stat);
  
  totalBytes = 0;
  writtenBytes = 0;
  recordsWritten = 0;
  
  for (const filePath of filePaths) {
    try {
      const stats = await stat(filePath);
      totalBytes += stats.size;
    } catch (error) {
      // Si no se puede leer el archivo, continuar con los demás
      console.warn(`No se pudo leer el tamaño de ${filePath}`);
    }
  }
}

/**
 * Actualiza el progreso con los bytes y registros escritos
 * @param {number} bytes - Bytes escritos en esta iteración
 * @param {number} records - Número de registros escritos (normalmente 1)
 */
export function updateProgress(bytes, records = 1) {
  writtenBytes += bytes;
  recordsWritten += records;
}

/**
 * Obtiene el progreso actual
 * @returns {{ percentage: number, recordsWritten: number }}
 */
export function getProgress() {
  const percentage = totalBytes > 0 
    ? Math.min(100, Math.round((writtenBytes / totalBytes) * 100))
    : 0;
  
  return {
    percentage,
    recordsWritten
  };
}

/**
 * Resetea el estado del progreso
 */
export function resetProgress() {
  totalBytes = 0;
  writtenBytes = 0;
  recordsWritten = 0;
  bytesReadByFile.clear();
}

/**
 * Establece los bytes leídos para un archivo específico
 * @param {string} filePath - Ruta del archivo
 * @param {number} bytes - Número de bytes leídos
 */
export function setBytesReadForFile(filePath, bytes) {
  bytesReadByFile.set(filePath, bytes);
}

/**
 * Obtiene los bytes leídos para un archivo específico
 * @param {string} filePath - Ruta del archivo
 * @returns {number} Número de bytes leídos, o 0 si no hay registro
 */
export function getBytesReadForFile(filePath) {
  return bytesReadByFile.get(filePath) || 0;
}

/**
 * Obtiene un Map con todos los bytes leídos por archivo
 * @returns {Map<string, number>} Map de filePath -> bytesRead
 */
export function getAllBytesRead() {
  return new Map(bytesReadByFile);
}

/**
 * Restaura el estado del progreso desde un checkpoint
 * @param {object} checkpointData - Datos del checkpoint
 * @param {number} checkpointData.bytesWritten - Bytes escritos en el archivo de salida
 * @param {number} checkpointData.recordsWritten - Número de registros escritos
 * @param {Array<{filePath: string, bytesRead: number}>} checkpointData.inputFiles - Estado de archivos de entrada
 */
export function restoreFromCheckpoint(checkpointData) {
  writtenBytes = checkpointData.bytesWritten || 0;
  recordsWritten = checkpointData.recordsWritten || 0;
  
  // Restaurar bytes leídos por archivo
  bytesReadByFile.clear();
  if (checkpointData.inputFiles && Array.isArray(checkpointData.inputFiles)) {
    for (const fileInfo of checkpointData.inputFiles) {
      if (fileInfo.filePath && typeof fileInfo.bytesRead === 'number') {
        bytesReadByFile.set(fileInfo.filePath, fileInfo.bytesRead);
      }
    }
  }
}

