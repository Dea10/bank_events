import fs from 'fs';
import { error } from './logger.js';

/**
 * Crea un writer para escribir en un archivo CSV
 * @param {string} outputPath - Ruta del archivo de salida
 * @returns {{ writeLine: (line: string) => void, close: () => void }}
 */
export function createFileWriter(outputPath) {
  const writeStream = fs.createWriteStream(outputPath);
  
  // Listener de errores del stream
  writeStream.on('error', (err) => {
    error('FILE_WRITE', 'Stream error', err, {
      File: outputPath
    });
  });
  
  return {
    /**
     * Escribe una línea en el archivo
     * @param {string} line - Línea a escribir (sin newline, se agrega automáticamente)
     */
    writeLine(line) {
      try {
        const result = writeStream.write(line + '\n');
        if (!result) {
          // Si el buffer está lleno, esperar el evento 'drain'
          writeStream.once('drain', () => {});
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
}

