import path from 'path';
import { mergeFiles } from '../services/merge.js';
import { config } from '../config/constants.js';
import { FileService } from '../services/fileService.js';
import { info, error } from '../utils/logger.js';
import { loadLatestCheckpoint } from '../services/checkpoint.js';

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
      
      // Verificar parámetros de query para resume y checkpoints
      const resume = req.query.resume === 'true';
      // Checkpoints están habilitados por defecto, se pueden deshabilitar con checkpoints=false
      const enableCheckpoints = req.query.checkpoints !== 'false';
      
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
      
      // Si resume está habilitado, verificar si existe checkpoint
      let checkpointInfo = null;
      if (resume) {
        const checkpoint = await loadLatestCheckpoint(outputFile);
        if (checkpoint) {
          checkpointInfo = {
            timestamp: checkpoint.timestamp,
            recordsWritten: checkpoint.recordsWritten,
            bytesWritten: checkpoint.bytesWritten
          };
        }
      }
      
      // Log de inicio de merge desde API
      info('API', 'Merge started via endpoint', {
        Files: csvFiles,
        Output: outputFile,
        Resume: resume,
        CheckpointsEnabled: enableCheckpoints
      });
      
      const modeMessage = resume ? ' (resume mode)' : '';
      const checkpointsMessage = enableCheckpoints ? ' (checkpoints enabled)' : '';
      console.log(`Iniciando merge con ${csvFiles.length} archivo(s)${modeMessage}${checkpointsMessage}:`);
      csvFiles.forEach(file => console.log(`  - ${file}`));
      console.log(`Archivo de salida: ${outputFile}\n`);
      
      if (resume && checkpointInfo) {
        console.log(`Resumiendo desde checkpoint:`);
        console.log(`  - Timestamp: ${checkpointInfo.timestamp}`);
        console.log(`  - Registros escritos: ${checkpointInfo.recordsWritten}`);
        console.log(`  - Bytes escritos: ${checkpointInfo.bytesWritten}\n`);
      }
      
      // Iniciar el merge en background (no esperar a que termine)
      mergeFiles(inputFiles, outputFile, { resume, enableCheckpoints })
        .then(() => {
          console.log(`\n✓ Merge completado. Archivo de salida: ${outputFile}`);
        })
        .catch((err) => {
          error('API', 'Error during merge execution', err, {
            route: '/merge',
            Files: csvFiles,
            Output: outputFile,
            Resume: resume
          });
          console.error('✗ Error durante el merge:', err);
        });
      
      const response = { 
        message: resume ? 'Merge iniciado (resume mode)' : 'Merge iniciado',
        filesCount: csvFiles.length,
        inputFiles: inputFiles,
        outputFile: outputFile
      };
      
      if (resume) {
        response.resume = true;
        if (checkpointInfo) {
          response.checkpoint = checkpointInfo;
        } else {
          response.checkpoint = null;
          response.message += ' (no checkpoint found, starting fresh)';
        }
      }
      
      if (enableCheckpoints) {
        response.checkpointsEnabled = true;
      }
      
      res.json(response);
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

