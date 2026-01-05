import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import { MergeController } from '../../../src/controllers/merge.controller.js';
import { vol } from 'memfs';

// Mock dependencies
vi.mock('../../../src/services/fileService.js', () => ({
  FileService: {
    getCsvFilesFromDataDir: vi.fn()
  }
}));

vi.mock('../../../src/services/merge.js', () => ({
  mergeFiles: vi.fn().mockResolvedValue(undefined)
}));

vi.mock('../../../src/utils/logger.js', () => ({
  info: vi.fn(),
  error: vi.fn()
}));

import { FileService } from '../../../src/services/fileService.js';
import { mergeFiles } from '../../../src/services/merge.js';

describe('MergeController', () => {
  let app;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.post('/merge', MergeController.startMerge);
    vi.clearAllMocks();
  });

  describe('POST /merge', () => {
    it('should start merge with specified files', async () => {
      const response = await request(app)
        .post('/merge')
        .send({
          files: ['banco1.csv', 'banco2.csv'],
          output: 'result.csv'
        })
        .expect(200);

      expect(response.body.message).toBe('Merge iniciado');
      expect(response.body.filesCount).toBe(2);
      expect(response.body.inputFiles).toContain('data/banco1.csv');
      expect(response.body.inputFiles).toContain('data/banco2.csv');
      expect(response.body.outputFile).toBe('output/result.csv');

      expect(mergeFiles).toHaveBeenCalledWith(
        ['data/banco1.csv', 'data/banco2.csv'],
        'output/result.csv'
      );
    });

    it('should auto-detect CSV files when files not specified', async () => {
      FileService.getCsvFilesFromDataDir.mockResolvedValue([
        'banco1.csv',
        'banco2.csv',
        'banco3.csv'
      ]);

      const response = await request(app)
        .post('/merge')
        .send({})
        .expect(200);

      expect(response.body.filesCount).toBe(3);
      expect(FileService.getCsvFilesFromDataDir).toHaveBeenCalled();
      expect(mergeFiles).toHaveBeenCalled();
    });

    it('should use default output when not specified', async () => {
      const response = await request(app)
        .post('/merge')
        .send({
          files: ['banco1.csv']
        })
        .expect(200);

      expect(response.body.outputFile).toBe('output/merged.csv');
    });

    it('should return 400 when no CSV files found', async () => {
      FileService.getCsvFilesFromDataDir.mockResolvedValue([]);

      const response = await request(app)
        .post('/merge')
        .send({})
        .expect(400);

      expect(response.body.error).toContain('No se encontraron archivos CSV');
      expect(mergeFiles).not.toHaveBeenCalled();
    });

    it('should return 400 when files array is empty', async () => {
      const response = await request(app)
        .post('/merge')
        .send({
          files: []
        })
        .expect(400);

      expect(response.body.error).toBeDefined();
    });

    it('should handle merge errors gracefully', async () => {
      FileService.getCsvFilesFromDataDir.mockResolvedValue(['banco1.csv']);
      mergeFiles.mockRejectedValue(new Error('Merge failed'));

      const response = await request(app)
        .post('/merge')
        .send({})
        .expect(200); // Controller returns 200, error handled in background

      // Error should be logged but not returned to client
      expect(response.body.message).toBe('Merge iniciado');
    });

    it('should return 500 on unexpected errors', async () => {
      FileService.getCsvFilesFromDataDir.mockRejectedValue(new Error('Unexpected error'));

      const response = await request(app)
        .post('/merge')
        .send({})
        .expect(500);

      expect(response.body.error).toBe('Internal server error');
    });
  });
});
