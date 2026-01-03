// Estado compartido para el progreso del merge
let totalBytes = 0;
let writtenBytes = 0;
let recordsWritten = 0;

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
}

