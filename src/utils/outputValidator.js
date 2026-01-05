import fs from 'fs';
import readline from 'readline';
import { error, warn } from './logger.js';

/**
 * Valida un archivo CSV parcial para determinar si es válido y puede ser usado para resume
 * @param {string} outputPath - Ruta del archivo de salida a validar
 * @param {object} checkpointData - Datos del checkpoint para comparar
 * @param {number} checkpointData.recordsWritten - Número de registros que debería tener el archivo
 * @returns {Promise<{valid: boolean, lineCount: number, reason?: string, hasPotentialDuplicates?: boolean, potentialDuplicateCount?: number, expectedRecords?: number, actualRecords?: number, estimatedDuplicateRange?: {from: number, to: number}}>} Resultado de la validación
 */
export async function validatePartialOutput(outputPath, checkpointData) {
  try {
    // Verificar que el archivo existe
    if (!fs.existsSync(outputPath)) {
      return {
        valid: false,
        lineCount: 0,
        reason: 'File does not exist'
      };
    }

    // Verificar que el archivo es legible
    try {
      await fs.promises.access(outputPath, fs.constants.R_OK);
    } catch (err) {
      return {
        valid: false,
        lineCount: 0,
        reason: 'File is not readable'
      };
    }

    // Leer el archivo línea por línea para validar formato CSV
    const fileStream = fs.createReadStream(outputPath);
    const rl = readline.createInterface({
      input: fileStream,
      crlfDelay: Infinity
    });

    let lineCount = 0;
    let hasHeader = false;
    let isValidCSV = true;
    let firstDataLine = null;

    for await (const line of rl) {
      lineCount++;
      
      // Primera línea debería ser el header o primera línea de datos
      if (lineCount === 1) {
        // Verificar si parece un header (contiene TIMESTAMP o es una línea CSV válida)
        if (line.includes('TIMESTAMP') || line.split(',').length > 1) {
          hasHeader = true;
          continue;
        } else {
          // Si no parece header, es la primera línea de datos
          firstDataLine = line;
        }
      } else if (lineCount === 2 && hasHeader) {
        // Segunda línea es la primera línea de datos si hay header
        firstDataLine = line;
      }

      // Validar formato básico CSV (debe tener al menos una coma)
      if (line.trim() && !line.includes(',')) {
        isValidCSV = false;
        warn('OUTPUT_VALIDATION', 'Line does not appear to be valid CSV', {
          File: outputPath,
          Line: lineCount,
          Content: line.substring(0, 50)
        });
      }
    }

    rl.close();
    fileStream.close();

    // Contar líneas de datos (excluyendo header si existe)
    const dataLineCount = hasHeader ? lineCount - 1 : lineCount;

    // Comparar con el checkpoint
    const expectedRecords = checkpointData?.recordsWritten || 0;
    const tolerance = Math.max(1, Math.floor(expectedRecords * 0.01)); // 1% de tolerancia o mínimo 1

    if (!isValidCSV) {
      return {
        valid: false,
        lineCount: dataLineCount,
        reason: 'File contains invalid CSV lines'
      };
    }

    // Verificar si el archivo tiene más registros que el checkpoint (posibles duplicados)
    if (dataLineCount > expectedRecords) {
      const duplicateCount = dataLineCount - expectedRecords;
      // Si la diferencia es mayor que la tolerancia, es un caso de posibles duplicados
      // pero aún consideramos el archivo válido para continuar
      if (duplicateCount > tolerance) {
        return {
          valid: true, // Aún válido, pero con advertencia
          lineCount: dataLineCount,
          hasHeader,
          hasPotentialDuplicates: true,
          potentialDuplicateCount: duplicateCount,
          expectedRecords: expectedRecords,
          actualRecords: dataLineCount,
          estimatedDuplicateRange: {
            from: expectedRecords + 1,
            to: dataLineCount
          }
        };
      }
    }

    // Verificar si el archivo tiene menos registros que el checkpoint (error)
    if (dataLineCount < expectedRecords) {
      const difference = expectedRecords - dataLineCount;
      if (difference > tolerance) {
        return {
          valid: false,
          lineCount: dataLineCount,
          reason: `Line count mismatch: expected ${expectedRecords} ± ${tolerance}, found ${dataLineCount}`
        };
      }
    }

    // Si llegamos aquí, el archivo es válido (dentro de la tolerancia)
    return {
      valid: true,
      lineCount: dataLineCount,
      hasHeader,
      hasPotentialDuplicates: false
    };
  } catch (err) {
    error('OUTPUT_VALIDATION', 'Error validating output file', err, {
      File: outputPath
    });
    return {
      valid: false,
      lineCount: 0,
      reason: `Validation error: ${err.message}`
    };
  }
}

/**
 * Elimina un archivo de salida si existe
 * @param {string} outputPath - Ruta del archivo a eliminar
 * @returns {Promise<boolean>} true si se eliminó, false si no existía o hubo error
 */
export async function deleteOutputFile(outputPath) {
  try {
    if (fs.existsSync(outputPath)) {
      await fs.promises.unlink(outputPath);
      return true;
    }
    return false;
  } catch (err) {
    error('OUTPUT_VALIDATION', 'Failed to delete output file', err, {
      File: outputPath
    });
    return false;
  }
}
