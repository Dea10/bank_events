import path from 'path';
import { mergeFiles } from '../services/merge.js';
import { config } from '../config/constants.js';
import { FileService } from '../services/fileService.js';
import { info, error } from '../utils/logger.js';

/**
 * Controlador para operaciones de merge
 */
export class MergeController {
  /**
   * Inicia el proceso de merge de archivos CSV
   * @param {import('express').Request} req - Request object
   * @param {import('express').Response} res - Response object
   */
  static async startMerge(req, res) {
    try {
      const { files, output } = req.body;
      
      // Si no se especifican archivos, tomar todos los CSV de data/
      let csvFiles;
      if (!files || !Array.isArray(files) || files.length === 0) {
        csvFiles = await FileService.getCsvFilesFromDataDir();
        
        if (csvFiles.length === 0) {
          const errorMsg = `No se encontraron archivos CSV en ${config.DATA_DIR}/. Coloca archivos CSV en el directorio data/ o especifica archivos en el campo "files".`;
          error('API', 'Error in endpoint /merge', new Error(errorMsg), {
            route: '/merge',
            statusCode: 400
          });
          return res.status(400).json({ 
            error: errorMsg
          });
        }
      } else {
        csvFiles = files;
      }
      
      // Si no se especifica output, usar el valor por defecto
      const outputFileName = output || config.DEFAULT_OUTPUT;
      
      // Agregar prefijo data/ a los archivos de entrada
      const inputFiles = csvFiles.map(file => path.join(config.DATA_DIR, file));
      
      // Agregar prefijo output/ al archivo de salida
      const outputFile = path.join(config.OUTPUT_DIR, outputFileName);
      
      // Log de inicio de merge desde API
      info('API', 'Merge started via endpoint', {
        Files: csvFiles,
        Output: outputFile
      });
      
      console.log(`Iniciando merge con ${csvFiles.length} archivo(s):`);
      csvFiles.forEach(file => console.log(`  - ${file}`));
      console.log(`Archivo de salida: ${outputFile}\n`);
      
      // Iniciar el merge en background (no esperar a que termine)
      mergeFiles(inputFiles, outputFile)
        .then(() => {
          console.log(`\n✓ Merge completado. Archivo de salida: ${outputFile}`);
        })
        .catch((err) => {
          error('API', 'Error during merge execution', err, {
            route: '/merge',
            Files: csvFiles,
            Output: outputFile
          });
          console.error('✗ Error durante el merge:', err);
        });
      
      res.json({ 
        message: 'Merge iniciado',
        filesCount: csvFiles.length,
        inputFiles: inputFiles,
        outputFile: outputFile
      });
    } catch (err) {
      error('API', 'Error in endpoint /merge', err, {
        route: '/merge'
      });
      res.status(500).json({
        error: 'Internal server error'
      });
    }
  }
}

