import fs from 'fs';
import { error } from './logger.js';

/**
 * Crea un writer para escribir en un archivo CSV
 * @param {string} outputPath - Ruta del archivo de salida
 * @param {object} [options] - Opciones opcionales
 * @param {boolean} [options.append] - Si true, abre el archivo en modo append (default: false)
 * @param {boolean} [options.trackBytes] - Si true, habilita el tracking de bytes escritos (default: false)
 * @returns {{ writeLine: (line: string) => void, close: () => Promise<void>, getBytesWritten?: () => number }}
 */
export function createFileWriter(outputPath, options = {}) {
  const { append = false, trackBytes = false } = options;
  
  // Configurar flags del stream según el modo
  const streamOptions = append ? { flags: 'a' } : {};
  const writeStream = fs.createWriteStream(outputPath, streamOptions);
  
  // Tracking de bytes escritos
  let bytesWritten = 0;
  
  // Si estamos en modo append y trackeando bytes, obtener el tamaño actual del archivo
  if (append && trackBytes && fs.existsSync(outputPath)) {
    try {
      const stats = fs.statSync(outputPath);
      bytesWritten = stats.size;
    } catch (err) {
      // Si no se puede leer el tamaño, empezar desde 0
      bytesWritten = 0;
    }
  }
  
  // Listener de errores del stream
  writeStream.on('error', (err) => {
    error('FILE_WRITE', 'Stream error', err, {
      File: outputPath
    });
  });
  
  // Flag para evitar múltiples listeners de drain simultáneos
  let isWaitingForDrain = false;
  
  const writer = {
    /**
     * Escribe una línea en el archivo
     * @param {string} line - Línea a escribir (sin newline, se agrega automáticamente)
     */
    writeLine(line) {
      try {
        const lineToWrite = line + '\n';
        const lineBytes = Buffer.byteLength(lineToWrite, 'utf8');
        
        // Actualizar contador de bytes si está habilitado
        if (trackBytes) {
          bytesWritten += lineBytes;
        }
        
        const result = writeStream.write(lineToWrite);
        if (!result && !isWaitingForDrain) {
          // Si el buffer está lleno, esperar el evento 'drain' solo si no hay otro listener esperando
          isWaitingForDrain = true;
          writeStream.once('drain', () => {
            isWaitingForDrain = false;
          });
        }
      } catch (err) {
        error('FILE_WRITE', 'Error writing line', err, {
          File: outputPath,
          Line: line
        });
        throw err; // Re-lanzar para que merge.js lo maneje
      }
    },
    
    /**
     * Cierra el stream de escritura
     */
    close() {
      return new Promise((resolve, reject) => {
        writeStream.end((error) => {
          if (error) {
            reject(error);
          } else {
            resolve();
          }
        });
      });
    }
  };
  
  // Agregar método getBytesWritten solo si trackBytes está habilitado
  if (trackBytes) {
    /**
     * Obtiene el número de bytes escritos hasta el momento
     * Solo disponible cuando trackBytes: true
     * @returns {number} Número de bytes escritos
     */
    writer.getBytesWritten = () => bytesWritten;
  }
  
  return writer;
}

