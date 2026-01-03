import fs from 'fs';
import { config } from '../config/constants.js';
import { error } from '../utils/logger.js';

/**
 * Servicio para operaciones con archivos
 */
export class FileService {
  /**
   * Lee todos los archivos CSV del directorio data/
   * @returns {Promise<string[]>} Array de nombres de archivos CSV
   */
  static async getCsvFilesFromDataDir() {
    try {
      const files = await fs.promises.readdir(config.DATA_DIR);
      // Filtrar solo archivos CSV (que terminen en .csv)
      return files.filter(file => file.toLowerCase().endsWith('.csv'));
    } catch (err) {
      error('FILE_SERVICE', 'Error reading data directory', err, {
        Directory: config.DATA_DIR
      });
      return [];
    }
  }
}

