import fs from 'fs';
import readline from 'readline';
import { error } from './logger.js';

/**
 * Crea un reader para leer un archivo CSV línea por línea
 * @param {string} filePath - Ruta del archivo CSV
 * @param {object} [options] - Opciones opcionales
 * @param {number} [options.startByte] - Byte position desde donde comenzar a leer (para resume)
 * @param {boolean} [options.trackBytes] - Si true, habilita el tracking de bytes leídos
 * @returns {{ readLine: () => Promise<string|null>, close: () => void, getBytesRead?: () => number }}
 */
export function createFileReader(filePath, options = {}) {
  const { startByte, trackBytes = false } = options;
  
  // Si se especifica startByte, crear stream desde esa posición
  const streamOptions = startByte !== undefined ? { start: startByte } : {};
  const fileStream = fs.createReadStream(filePath, streamOptions);
  
  // Tracking de bytes leídos
  let bytesRead = startByte || 0;
  
  // Listener de errores del stream
  fileStream.on('error', (err) => {
    error('FILE_READ', 'Stream error', err, {
      File: filePath
    });
  });
  
  // Si trackBytes está habilitado, trackear bytes cuando se leen datos
  if (trackBytes) {
    fileStream.on('data', (chunk) => {
      bytesRead += chunk.length;
    });
  }
  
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
  // Si estamos resumiendo desde un byte específico, necesitamos determinar si ya pasamos el header
  // Esto se manejará automáticamente al leer la primera línea
  const lineIterator = rl[Symbol.asyncIterator]();
  
  const reader = {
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
        // Si estamos trackeando bytes y esta es la primera línea (header), actualizar contador
        if (trackBytes && startByte === undefined) {
          // El header ya fue leído por el stream, bytesRead ya incluye su tamaño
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
  
  // Agregar método getBytesRead solo si trackBytes está habilitado
  if (trackBytes) {
    /**
     * Obtiene el número de bytes leídos hasta el momento
     * Solo disponible cuando trackBytes: true
     * @returns {number} Número de bytes leídos
     */
    reader.getBytesRead = () => {
      // bytesRead se actualiza automáticamente por el listener 'data'
      // Pero también necesitamos considerar el estado actual del stream
      return bytesRead;
    };
  }
  
  return reader;
}

