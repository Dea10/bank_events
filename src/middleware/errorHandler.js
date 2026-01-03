import { error } from '../utils/logger.js';

/**
 * Middleware centralizado para manejo de errores
 * Debe ser el último middleware en la cadena
 */
export function errorHandler(err, req, res, next) {
  // Log del error
  error('API', 'Unhandled error', err, {
    route: req.path,
    method: req.method,
    statusCode: err.statusCode || 500
  });
  
  // Respuesta de error estructurada
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal server error';
  
  res.status(statusCode).json({
    error: message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
}

/**
 * Middleware para manejar rutas no encontradas (404)
 */
export function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route ${req.method} ${req.path} not found`
  });
}

