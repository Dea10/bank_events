import express from 'express';
import { MergeController } from '../controllers/merge.controller.js';

const router = express.Router();

/**
 * @swagger
 * /merge:
 *   post:
 *     summary: Inicia el proceso de merge de archivos CSV
 *     description: |
 *       Fusiona múltiples archivos CSV ordenados por TIMESTAMP en un solo archivo.
 *       Si no se especifican archivos, toma automáticamente todos los CSV del directorio data/.
 *       Los checkpoints están habilitados por defecto y se guardan cada 1000 registros.
 *     tags:
 *       - Merge
 *     parameters:
 *       - in: query
 *         name: resume
 *         schema:
 *           type: boolean
 *           default: false
 *         description: Si es true, reanuda el merge desde el último checkpoint guardado
 *       - in: query
 *         name: checkpoints
 *         schema:
 *           type: boolean
 *           default: true
 *         description: Si es false, deshabilita el guardado de checkpoints (habilitados por defecto)
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               files:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: Array de nombres de archivos CSV (opcional, si no se especifica toma todos de data/)
 *                 example: ["banco1.csv", "banco2.csv"]
 *               output:
 *                 type: string
 *                 description: Nombre del archivo de salida (opcional, por defecto merged.csv)
 *                 example: "merged.csv"
 *     responses:
 *       200:
 *         description: Merge iniciado exitosamente
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: "Merge iniciado"
 *                 filesCount:
 *                   type: number
 *                   example: 2
 *                 inputFiles:
 *                   type: array
 *                   items:
 *                     type: string
 *                 outputFile:
 *                   type: string
 *       400:
 *         description: Error en la solicitud (no se encontraron archivos CSV)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 */
router.post('/', MergeController.startMerge);

export default router;

