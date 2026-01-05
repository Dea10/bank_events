import fs from 'fs';
import path from 'path';
import { config } from '../config/constants.js';
import { info, error } from '../utils/logger.js';

const CHECKPOINT_DIR = config.CHECKPOINT_DIR || 'checkpoints';

/**
 * Asegura que el directorio de checkpoints existe
 * @returns {boolean} true si el directorio existe o fue creado, false en caso de error
 */
function ensureCheckpointDirectory() {
  try {
    if (!fs.existsSync(CHECKPOINT_DIR)) {
      fs.mkdirSync(CHECKPOINT_DIR, { recursive: true });
    }
    return true;
  } catch (err) {
    error('CHECKPOINT', 'Failed to create checkpoint directory', err, {
      Directory: CHECKPOINT_DIR
    });
    return false;
  }
}

/**
 * Genera el nombre del archivo de checkpoint basado en el archivo de salida
 * Un archivo por día, se reescribe cada vez que se guarda un checkpoint
 * @param {string} outputFile - Ruta del archivo de salida
 * @returns {string} Nombre del archivo de checkpoint
 */
function generateCheckpointFileName(outputFile) {
  const baseName = path.basename(outputFile, path.extname(outputFile));
  const today = new Date();
  const dateStr = today.toISOString().split('T')[0]; // YYYY-MM-DD
  return `${baseName}-${dateStr}.checkpoint.json`;
}

/**
 * Genera la ruta completa del archivo de checkpoint
 * @param {string} outputFile - Ruta del archivo de salida
 * @returns {string} Ruta completa del archivo de checkpoint
 */
export function getCheckpointPath(outputFile) {
  const fileName = generateCheckpointFileName(outputFile);
  return path.join(CHECKPOINT_DIR, fileName);
}

/**
 * Guarda un checkpoint del proceso de merge
 * @param {object} checkpointData - Datos del checkpoint
 * @param {string} checkpointData.outputFile - Ruta del archivo de salida
 * @param {Array<{filePath: string, bytesRead: number, completed: boolean}>} checkpointData.inputFiles - Estado de archivos de entrada
 * @param {number} checkpointData.bytesWritten - Bytes escritos en el archivo de salida
 * @param {number} checkpointData.recordsWritten - Número de registros escritos
 * @returns {Promise<string|null>} Ruta del checkpoint guardado o null si falló
 */
export async function saveCheckpoint(checkpointData) {
  try {
    if (!ensureCheckpointDirectory()) {
      return null;
    }

    const checkpointPath = getCheckpointPath(checkpointData.outputFile);
    const checkpoint = {
      timestamp: new Date().toISOString(),
      outputFile: checkpointData.outputFile,
      inputFiles: checkpointData.inputFiles || [],
      bytesWritten: checkpointData.bytesWritten || 0,
      recordsWritten: checkpointData.recordsWritten || 0
    };

    await fs.promises.writeFile(
      checkpointPath,
      JSON.stringify(checkpoint, null, 2),
      'utf8'
    );

    // No loguear checkpoint guardado para reducir verbosidad en logs
    // Solo se loguean errores y eventos importantes (carga, limpieza)

    return checkpointPath;
  } catch (err) {
    error('CHECKPOINT', 'Failed to save checkpoint', err, {
      OutputFile: checkpointData.outputFile
    });
    return null;
  }
}

/**
 * Carga el checkpoint para el archivo de salida del día actual
 * @param {string} outputFile - Ruta del archivo de salida
 * @returns {Promise<object|null>} Datos del checkpoint o null si no existe o hay error
 */
export async function loadLatestCheckpoint(outputFile) {
  try {
    if (!fs.existsSync(CHECKPOINT_DIR)) {
      return null;
    }

    const checkpointPath = getCheckpointPath(outputFile);
    
    if (!fs.existsSync(checkpointPath)) {
      return null;
    }

    const checkpointContent = await fs.promises.readFile(
      checkpointPath,
      'utf8'
    );
    const checkpoint = JSON.parse(checkpointContent);

    info('CHECKPOINT', 'Checkpoint loaded', {
      Path: checkpointPath,
      Records: checkpoint.recordsWritten,
      BytesWritten: checkpoint.bytesWritten
    });

    return checkpoint;
  } catch (err) {
    error('CHECKPOINT', 'Failed to load checkpoint', err, {
      OutputFile: outputFile
    });
    return null;
  }
}

/**
 * Elimina el checkpoint del día actual para un archivo de salida
 * @param {string} outputFile - Ruta del archivo de salida
 * @returns {Promise<number>} Número de checkpoints eliminados (0 o 1)
 */
export async function deleteAllCheckpointsForOutput(outputFile) {
  try {
    const checkpointPath = getCheckpointPath(outputFile);
    
    if (fs.existsSync(checkpointPath)) {
      await fs.promises.unlink(checkpointPath);
      return 1;
    }
    return 0;
  } catch (err) {
    error('CHECKPOINT', 'Failed to delete checkpoint', err, {
      OutputFile: outputFile
    });
    return 0;
  }
}
