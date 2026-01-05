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
  error: vi.fn(),
  warn: vi.fn()
}));

vi.mock('../../../src/services/checkpoint.js', () => ({
  loadLatestCheckpoint: vi.fn()
}));

import { FileService } from '../../../src/services/fileService.js';
import { mergeFiles } from '../../../src/services/merge.js';
import { loadLatestCheckpoint } from '../../../src/services/checkpoint.js';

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
        'output/result.csv',
        { resume: false, enableCheckpoints: false }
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

    it('should enable resume mode when resume query parameter is true', async () => {
      FileService.getCsvFilesFromDataDir.mockResolvedValue(['banco1.csv']);
      loadLatestCheckpoint.mockResolvedValue({
        timestamp: '2025-01-01T10:00:00Z',
        recordsWritten: 100,
        bytesWritten: 5000
      });

      const response = await request(app)
        .post('/merge?resume=true')
        .send({})
        .expect(200);

      expect(response.body.resume).toBe(true);
      expect(response.body.checkpointsEnabled).toBe(true);
      expect(response.body.checkpoint).toBeDefined();
      expect(response.body.checkpoint.recordsWritten).toBe(100);

      expect(mergeFiles).toHaveBeenCalledWith(
        expect.any(Array),
        expect.any(String),
        { resume: true, enableCheckpoints: true }
      );
    });

    it('should handle resume when no checkpoint exists', async () => {
      FileService.getCsvFilesFromDataDir.mockResolvedValue(['banco1.csv']);
      loadLatestCheckpoint.mockResolvedValue(null);

      const response = await request(app)
        .post('/merge?resume=true')
        .send({})
        .expect(200);

      expect(response.body.resume).toBe(true);
      expect(response.body.checkpoint).toBeNull();
      expect(response.body.message).toContain('no checkpoint found');

      expect(mergeFiles).toHaveBeenCalledWith(
        expect.any(Array),
        expect.any(String),
        { resume: true, enableCheckpoints: true }
      );
    });

    it('should enable checkpoints when checkpoints query parameter is true', async () => {
      FileService.getCsvFilesFromDataDir.mockResolvedValue(['banco1.csv']);

      const response = await request(app)
        .post('/merge?checkpoints=true')
        .send({})
        .expect(200);

      expect(response.body.checkpointsEnabled).toBe(true);
      expect(response.body.resume).toBeUndefined();

      expect(mergeFiles).toHaveBeenCalledWith(
        expect.any(Array),
        expect.any(String),
        { resume: false, enableCheckpoints: true }
      );
    });

    it('should not enable resume or checkpoints when query parameters are not provided', async () => {
      FileService.getCsvFilesFromDataDir.mockResolvedValue(['banco1.csv']);

      const response = await request(app)
        .post('/merge')
        .send({})
        .expect(200);

      expect(response.body.resume).toBeUndefined();
      expect(response.body.checkpointsEnabled).toBeUndefined();

      expect(mergeFiles).toHaveBeenCalledWith(
        expect.any(Array),
        expect.any(String),
        { resume: false, enableCheckpoints: false }
      );
    });
  });
});
