import fs from 'fs';
import readline from 'readline';
import { error } from './logger.js';

/**
 * Crea un reader para leer un archivo CSV línea por línea
 * @param {string} filePath - Ruta del archivo CSV
 * @returns {{ readLine: () => Promise<string|null>, close: () => void }}
 */
export function createFileReader(filePath) {
  const fileStream = fs.createReadStream(filePath);
  
  // Listener de errores del stream
  fileStream.on('error', (err) => {
    error('FILE_READ', 'Stream error', err, {
      File: filePath
    });
  });
  
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });
  
  // Listener de errores de readline
  rl.on('error', (err) => {
    error('FILE_READ', 'Readline error', err, {
      File: filePath
    });
  });
  
  let headerSkipped = false;
  const lineIterator = rl[Symbol.asyncIterator]();
  
  return {
    /**
     * Lee la siguiente línea del archivo
     * Omite automáticamente la primera línea (header)
     * @returns {Promise<string|null>} La línea leída o null si terminó el archivo
     */
    async readLine() {
      if (!headerSkipped) {
        const { value } = await lineIterator.next();
        headerSkipped = true;
        if (value === undefined) {
          return null;
        }
      }
      
      const { value, done } = await lineIterator.next();
      if (done || value === undefined) {
        return null;
      }
      
      return value;
    },
    
    /**
     * Cierra el stream del archivo
     */
    close() {
      rl.close();
      fileStream.close();
    }
  };
}

