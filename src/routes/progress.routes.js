import express from 'express';
import { ProgressController } from '../controllers/progress.controller.js';

const router = express.Router();

/**
 * @swagger
 * /progress:
 *   get:
 *     summary: Consulta el progreso del merge actual
 *     description: Retorna el porcentaje de progreso y número de registros escritos
 *     responses:
 *       200:
 *         description: Progreso actual del merge
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 percentage:
 *                   type: number
 *                   description: Porcentaje de progreso (0-100)
 *                   example: 45
 *                 recordsWritten:
 *                   type: number
 *                   description: Número de registros escritos hasta el momento
 *                   example: 1234
 */
router.get('/', ProgressController.getProgress);

export default router;

