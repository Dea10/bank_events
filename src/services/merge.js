import { createFileReader } from '../utils/fileReader.js';
import { createFileWriter } from '../utils/fileWriter.js';
import { 
  initializeProgress, 
  updateProgress, 
  getProgress,
  setBytesReadForFile,
  getBytesReadForFile,
  restoreFromCheckpoint
} from './progress.js';
import { info, error, warn } from '../utils/logger.js';
import { 
  saveCheckpoint, 
  loadLatestCheckpoint, 
  deleteAllCheckpointsForOutput 
} from './checkpoint.js';
import { validatePartialOutput, deleteOutputFile } from '../utils/outputValidator.js';
import { config } from '../config/constants.js';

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
 * @param {object} [options] - Opciones opcionales
 * @param {boolean} [options.resume] - Si true, intenta reanudar desde un checkpoint (default: false)
 * @param {boolean} [options.enableCheckpoints] - Si true, habilita guardado periódico de checkpoints (default: true)
 */
export async function mergeFiles(inputFiles, outputFile, options = {}) {
  const { resume = false, enableCheckpoints = true } = options;
  
  // Si resume está habilitado, enableCheckpoints también debe estar habilitado
  const shouldUseCheckpoints = enableCheckpoints || resume;
  // Manejar resume si está habilitado
  let checkpointData = null;
  let checkpointPath = null;
  let validationResult = null; // Guardar resultado de validación para usar después
  
  if (resume) {
    info('RESUME', 'Attempting to resume from checkpoint', {
      OutputFile: outputFile
    });
    
    checkpointData = await loadLatestCheckpoint(outputFile);
    
    if (!checkpointData) {
      warn('RESUME', 'No checkpoint found, starting fresh merge', {
        OutputFile: outputFile
      });
    } else {
      // Validar archivo de salida parcial
      validationResult = await validatePartialOutput(outputFile, checkpointData);
      
      if (validationResult.valid) {
        // Verificar si hay posibles duplicados
        if (validationResult.hasPotentialDuplicates) {
          warn('RESUME', 'Potential duplicate records detected', {
            OutputFile: outputFile,
            ExpectedRecords: validationResult.expectedRecords,
            ActualRecords: validationResult.actualRecords,
            PotentialDuplicateCount: validationResult.potentialDuplicateCount,
            EstimatedDuplicateRange: validationResult.estimatedDuplicateRange,
            Message: `Output file has ${validationResult.potentialDuplicateCount} more records than checkpoint. These records may be duplicated during resume.`
          });
        }
        
        info('RESUME', 'Output file validated, resuming from checkpoint', {
          OutputFile: outputFile,
          RecordsWritten: checkpointData.recordsWritten,
          BytesWritten: checkpointData.bytesWritten,
          HasPotentialDuplicates: validationResult.hasPotentialDuplicates || false
        });
      } else {
        warn('RESUME', 'Output file validation failed, starting fresh', {
          OutputFile: outputFile,
          Reason: validationResult.reason,
          LineCount: validationResult.lineCount
        });
        
        // Eliminar archivo corrupto
        await deleteOutputFile(outputFile);
        checkpointData = null; // No usar checkpoint si el archivo es inválido
        validationResult = null;
      }
    }
  }
  
  // Log de inicio de proceso general
  info('MERGE', 'Starting merge', {
    Files: inputFiles,
    Output: outputFile,
    Resume: resume,
    CheckpointsEnabled: shouldUseCheckpoints
  });
  
  // Inicializar progreso calculando tamaño total
  await initializeProgress(inputFiles);
  
  // Si estamos resumiendo desde un checkpoint válido, restaurar el progreso DESPUÉS de inicializar
  // Esto asegura que el porcentaje refleje correctamente el progreso acumulado
  if (resume && checkpointData && validationResult && validationResult.valid) {
    restoreFromCheckpoint(checkpointData);
  }
  
  // Crear readers para todos los archivos
  // Si estamos resumiendo, usar las posiciones de byte guardadas
  const readers = inputFiles.map(filePath => {
    const bytesRead = checkpointData 
      ? checkpointData.inputFiles.find(f => f.filePath === filePath)?.bytesRead || 0
      : 0;
    
    const readerOptions = shouldUseCheckpoints 
      ? { trackBytes: true, startByte: bytesRead > 0 ? bytesRead : undefined }
      : {};
    
    return {
      reader: createFileReader(filePath, readerOptions),
      filePath,
      bytesRead: bytesRead
    };
  });
  
  // Crear writer para el archivo de salida
  // Si estamos resumiendo y el checkpoint es válido, usar modo append
  const writerOptions = shouldUseCheckpoints
    ? { 
        append: resume && checkpointData !== null, 
        trackBytes: true 
      }
    : {};
  
  const writer = createFileWriter(outputFile, writerOptions);
  
  // Array para mantener la línea actual de cada archivo
  const currentLines = [];
  
  // Contador de líneas procesadas por archivo
  const linesProcessedByFile = new Map();
  
  // Leer la primera línea de cada archivo
  for (const { reader, filePath } of readers) {
    try {
      // Log de inicio de lectura por archivo
      info('FILE_READ', 'Starting file read', { File: filePath });
      linesProcessedByFile.set(filePath, 0);
      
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
          linesProcessedByFile.set(filePath, 1);
        } else {
          // Log de línea sin timestamp válido
          warn('MERGE', 'Line without valid timestamp', {
            File: filePath,
            Line: line
          });
        }
      }
    } catch (err) {
      // Log de error al leer línea inicial
      error('FILE_READ', 'Error reading initial line', err, {
        File: filePath
      });
    }
  }
  
  // Loop principal: mientras haya líneas disponibles
  let totalRecordsWritten = checkpointData?.recordsWritten || 0;
  let recordsSinceLastCheckpoint = 0;
  
  while (currentLines.length > 0) {
    // Encontrar la línea con el TIMESTAMP más pequeño
    let minIndex = 0;
    for (let i = 1; i < currentLines.length; i++) {
      if (compareTimestamps(currentLines[i].timestamp, currentLines[minIndex].timestamp) < 0) {
        minIndex = i;
      }
    }
    
    // Obtener la línea con timestamp mínimo
    const { reader, currentLine, filePath } = currentLines[minIndex];
    
    try {
      // Escribir la línea al archivo final
      writer.writeLine(currentLine);
      
      // Actualizar progreso (contar bytes de la línea escrita)
      const bytesWritten = Buffer.byteLength(currentLine + '\n', 'utf8');
      updateProgress(bytesWritten, 1);
      totalRecordsWritten++;
      recordsSinceLastCheckpoint++;
      
      // Si checkpoints están habilitados, actualizar bytes leídos para este archivo
      if (shouldUseCheckpoints && reader.getBytesRead) {
        const bytesRead = reader.getBytesRead();
        setBytesReadForFile(filePath, bytesRead);
      }
      
      // Guardar checkpoint periódicamente si está habilitado
      if (shouldUseCheckpoints && recordsSinceLastCheckpoint >= config.CHECKPOINT_INTERVAL) {
        const bytesWrittenTotal = writer.getBytesWritten ? writer.getBytesWritten() : 0;
        const inputFilesState = inputFiles.map(fPath => ({
          filePath: fPath,
          bytesRead: shouldUseCheckpoints ? getBytesReadForFile(fPath) : 0,
          completed: !readers.find(r => r.filePath === fPath)
        }));
        
        checkpointPath = await saveCheckpoint({
          outputFile,
          inputFiles: inputFilesState,
          bytesWritten: bytesWrittenTotal,
          recordsWritten: totalRecordsWritten
        });
        
        recordsSinceLastCheckpoint = 0;
      }
      
      // Incrementar contador de líneas procesadas para este archivo
      const currentCount = linesProcessedByFile.get(filePath) || 0;
      linesProcessedByFile.set(filePath, currentCount + 1);
    } catch (err) {
      // Log de error al escribir línea
      error('FILE_WRITE', 'Error writing line', err, {
        File: outputFile,
        Line: currentLine
      });
      
      // Si checkpoints están habilitados, guardar checkpoint de emergencia
      if (shouldUseCheckpoints) {
        const bytesWrittenTotal = writer.getBytesWritten ? writer.getBytesWritten() : 0;
        const inputFilesState = inputFiles.map(fPath => ({
          filePath: fPath,
          bytesRead: getBytesReadForFile(fPath),
          completed: false
        }));
        
        await saveCheckpoint({
          outputFile,
          inputFiles: inputFilesState,
          bytesWritten: bytesWrittenTotal,
          recordsWritten: totalRecordsWritten
        });
        
        error('CHECKPOINT', 'Emergency checkpoint saved after write error', err, {
          OutputFile: outputFile,
          RecordsWritten: totalRecordsWritten,
          File: filePath
        });
      }
      
      throw err; // Re-lanzar error para que el caller lo maneje
    }
    
    // Leer la siguiente línea de ese reader
    let nextLine = null;
    try {
      nextLine = await reader.readLine();
    } catch (err) {
      // Log de error al leer línea
      const lineNumber = linesProcessedByFile.get(filePath) || 0;
      error('FILE_READ', 'Error reading line', err, {
        File: filePath,
        Line: lineNumber + 1,
        Content: currentLine
      });
      
      // Si checkpoints están habilitados, guardar checkpoint de emergencia
      if (shouldUseCheckpoints) {
        const bytesWrittenTotal = writer.getBytesWritten ? writer.getBytesWritten() : 0;
        const inputFilesState = inputFiles.map(fPath => ({
          filePath: fPath,
          bytesRead: getBytesReadForFile(fPath),
          completed: fPath === filePath // Este archivo falló
        }));
        
        await saveCheckpoint({
          outputFile,
          inputFiles: inputFilesState,
          bytesWritten: bytesWrittenTotal,
          recordsWritten: totalRecordsWritten
        });
        
        error('CHECKPOINT', 'Emergency checkpoint saved after read error', err, {
          OutputFile: outputFile,
          RecordsWritten: totalRecordsWritten,
          File: filePath,
          BytesRead: getBytesReadForFile(filePath)
        });
      }
      
      // Si falla la lectura, cerrar este reader
      reader.close();
      currentLines.splice(minIndex, 1);
      continue;
    }
    
    if (nextLine === null) {
      // Este archivo terminó, cerrar reader y remover del array
      const linesProcessed = linesProcessedByFile.get(filePath) || 0;
      info('FILE_READ', 'File read completed', {
        File: filePath,
        'Lines processed': linesProcessed
      });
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
        warn('MERGE', 'Line without valid timestamp', {
          File: filePath,
          Line: nextLine
        });
        const linesProcessed = linesProcessedByFile.get(filePath) || 0;
        info('FILE_READ', 'File read completed', {
          File: filePath,
          'Lines processed': linesProcessed
        });
        reader.close();
        currentLines.splice(minIndex, 1);
      }
    }
  }
  
  // Cerrar el writer
  try {
    await writer.close();
    info('FILE_WRITE', 'File write completed', {
      File: outputFile,
      'Total lines': totalRecordsWritten
    });
  } catch (err) {
    error('FILE_WRITE', 'Error closing writer', err, {
      File: outputFile
    });
    
    // Si checkpoints están habilitados, guardar checkpoint de emergencia
    if (shouldUseCheckpoints) {
      const bytesWrittenTotal = writer.getBytesWritten ? writer.getBytesWritten() : 0;
      const inputFilesState = inputFiles.map(fPath => ({
        filePath: fPath,
        bytesRead: getBytesReadForFile(fPath),
        completed: false
      }));
      
      await saveCheckpoint({
        outputFile,
        inputFiles: inputFilesState,
        bytesWritten: bytesWrittenTotal,
        recordsWritten: totalRecordsWritten
      });
      
      error('CHECKPOINT', 'Emergency checkpoint saved after close error', err, {
        OutputFile: outputFile,
        RecordsWritten: totalRecordsWritten
      });
    }
    
    throw err;
  }
  
  // Si checkpoints están habilitados y el merge fue exitoso, eliminar checkpoints
  if (shouldUseCheckpoints) {
    const deletedCount = await deleteAllCheckpointsForOutput(outputFile);
    if (deletedCount > 0) {
      info('CHECKPOINT', 'Checkpoints cleaned up after successful merge', {
        OutputFile: outputFile,
        DeletedCount: deletedCount
      });
    }
  }
  
  // Log de finalización del proceso general
  const progress = getProgress();
  info('MERGE', 'Merge completed', {
    'Records written': totalRecordsWritten,
    File: outputFile,
    'Final percentage': `${progress.percentage}%`,
    Resumed: resume && checkpointData !== null
  });
  
  if (resume && checkpointData) {
    const recordsAdded = totalRecordsWritten - checkpointData.recordsWritten;
    
    info('RESUME', 'Merge completed after resume', {
      OutputFile: outputFile,
      InitialRecords: checkpointData.recordsWritten,
      FinalRecords: totalRecordsWritten,
      RecordsAdded: recordsAdded
    });
    
    // Si detectamos posibles duplicados durante el resume, loguear advertencia final
    if (validationResult?.hasPotentialDuplicates) {
      warn('RESUME', 'Resume completed with potential duplicates', {
        OutputFile: outputFile,
        PotentialDuplicateCount: validationResult.potentialDuplicateCount,
        EstimatedDuplicateRange: validationResult.estimatedDuplicateRange,
        FinalRecordCount: totalRecordsWritten,
        Message: 'Please verify output file for duplicate records in the specified range.'
      });
    }
  }
}

