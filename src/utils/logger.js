import fs from 'fs';
import path from 'path';

const LOGS_DIR = 'logs';

/**
 * Obtiene el nombre del archivo de log basado en la fecha actual
 * @returns {string} Nombre del archivo de log (ej: merge-2025-01-15.log)
 */
function getLogFileName() {
  const today = new Date();
  const dateStr = today.toISOString().split('T')[0]; // YYYY-MM-DD
  return `merge-${dateStr}.log`;
}

/**
 * Obtiene la ruta completa del archivo de log
 * @returns {string} Ruta completa del archivo de log
 */
function getLogFilePath() {
  return path.join(LOGS_DIR, getLogFileName());
}

/**
 * Asegura que el directorio de logs existe
 * Si falla, retorna false pero no lanza error
 */
function ensureLogsDirectory() {
  try {
    if (!fs.existsSync(LOGS_DIR)) {
      fs.mkdirSync(LOGS_DIR, { recursive: true });
    }
    return true;
  } catch (error) {
    // Si falla crear el directorio, usar console como fallback
    console.error('[LOGGER] Failed to create logs directory:', error.message);
    return false;
  }
}

/**
 * Formatea el timestamp para los logs
 * @returns {string} Timestamp formateado (YYYY-MM-DD HH:mm:ss)
 */
function formatTimestamp() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

/**
 * Formatea los metadatos para el log
 * @param {object} metadata - Objeto con metadatos adicionales
 * @returns {string} Metadatos formateados como string
 */
function formatMetadata(metadata) {
  if (!metadata || Object.keys(metadata).length === 0) {
    return '';
  }
  
  try {
    const parts = Object.entries(metadata)
      .map(([key, value]) => {
        // Si el valor es un objeto o array, convertirlo a JSON string
        if (typeof value === 'object') {
          return `${key}: ${JSON.stringify(value)}`;
        }
        return `${key}: ${value}`;
      });
    return ' - ' + parts.join(', ');
  } catch (error) {
    return '';
  }
}

/**
 * Función principal de logging
 * Maneja errores internamente para no bloquear el proceso principal
 * @param {string} level - Nivel de log (INFO, ERROR, WARN)
 * @param {string} context - Contexto del log (MERGE, FILE_READ, API, etc.)
 * @param {string} message - Mensaje del log
 * @param {object} metadata - Metadatos adicionales (opcional)
 */
function log(level, context, message, metadata = {}) {
  try {
    const timestamp = formatTimestamp();
    const metadataStr = formatMetadata(metadata);
    const logLine = `[${timestamp}] [${level}] [${context}] ${message}${metadataStr}\n`;
    
    // Intentar escribir al archivo de forma asíncrona para no bloquear
    if (ensureLogsDirectory()) {
      const logFilePath = getLogFilePath();
      // Usar appendFile asíncrono para no bloquear el thread principal
      fs.promises.appendFile(logFilePath, logLine, 'utf8').catch(() => {
        // Si falla la escritura asíncrona, intentar fallback síncrono solo para errores críticos
        if (level === 'ERROR') {
          try {
            fs.appendFileSync(logFilePath, logLine, 'utf8');
          } catch (syncErr) {
            // Si incluso esto falla, usar console
            console.error('[LOGGER] Failed to write log:', syncErr.message);
          }
        }
      });
    } else {
      // Fallback a console si no se puede escribir al archivo
      console.log(logLine.trim());
    }
  } catch (error) {
    // Si falla el logging, solo registrar en console.error y continuar
    // Nunca lanzar excepción que pueda bloquear el proceso principal
    console.error('[LOGGER] Failed to write log:', error.message);
    // También intentar escribir el log original a console como fallback
    try {
      const timestamp = formatTimestamp();
      const metadataStr = formatMetadata(metadata);
      console.log(`[${timestamp}] [${level}] [${context}] ${message}${metadataStr}`);
    } catch (fallbackError) {
      // Si incluso esto falla, ignorar silenciosamente
    }
  }
}

/**
 * Log de nivel INFO
 * @param {string} context - Contexto del log
 * @param {string} message - Mensaje del log
 * @param {object} metadata - Metadatos adicionales (opcional)
 */
export function info(context, message, metadata = {}) {
  log('INFO', context, message, metadata);
}

/**
 * Log de nivel ERROR
 * @param {string} context - Contexto del log
 * @param {string} message - Mensaje del log
 * @param {Error|string} error - Error objeto o mensaje de error
 * @param {object} metadata - Metadatos adicionales (opcional)
 */
export function error(context, message, error = null, metadata = {}) {
  const errorMetadata = { ...metadata };
  
  if (error) {
    if (error instanceof Error) {
      errorMetadata.Error = error.message;
      if (error.stack) {
        errorMetadata.Stack = error.stack.split('\n')[0]; // Solo primera línea del stack
      }
    } else {
      errorMetadata.Error = String(error);
    }
  }
  
  log('ERROR', context, message, errorMetadata);
}

/**
 * Log de nivel WARN
 * @param {string} context - Contexto del log
 * @param {string} message - Mensaje del log
 * @param {object} metadata - Metadatos adicionales (opcional)
 */
export function warn(context, message, metadata = {}) {
  log('WARN', context, message, metadata);
}

