import { getProgress } from '../services/progress.js';
import { info, error } from '../utils/logger.js';

/**
 * Controlador para operaciones de progreso
 */
export class ProgressController {
  /**
   * Obtiene el progreso actual del merge
   * @param {import('express').Request} req - Request object
   * @param {import('express').Response} res - Response object
   */
  static async getProgress(req, res) {
    try {
      const progress = getProgress();
      
      // Log de consulta de progreso
      info('API', 'Progress query', {
        Percentage: `${progress.percentage}%`,
        Records: progress.recordsWritten
      });
      
      res.json(progress);
    } catch (err) {
      error('API', 'Error in endpoint /progress', err, {
        route: '/progress'
      });
      res.status(500).json({
        error: 'Internal server error'
      });
    }
  }
}

