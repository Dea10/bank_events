import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import { ProgressController } from '../../../src/controllers/progress.controller.js';

// Mock progress service
vi.mock('../../../src/services/progress.js', () => ({
  getProgress: vi.fn()
}));

vi.mock('../../../src/utils/logger.js', () => ({
  info: vi.fn(),
  error: vi.fn()
}));

import { getProgress } from '../../../src/services/progress.js';

describe('ProgressController', () => {
  let app;

  beforeEach(() => {
    app = express();
    app.get('/progress', ProgressController.getProgress);
    vi.clearAllMocks();
  });

  describe('GET /progress', () => {
    it('should return progress with 0%', async () => {
      getProgress.mockReturnValue({
        percentage: 0,
        recordsWritten: 0
      });

      const response = await request(app)
        .get('/progress')
        .expect(200);

      expect(response.body).toEqual({
        percentage: 0,
        recordsWritten: 0
      });
    });

    it('should return progress with 50%', async () => {
      getProgress.mockReturnValue({
        percentage: 50,
        recordsWritten: 500
      });

      const response = await request(app)
        .get('/progress')
        .expect(200);

      expect(response.body).toEqual({
        percentage: 50,
        recordsWritten: 500
      });
    });

    it('should return progress with 100%', async () => {
      getProgress.mockReturnValue({
        percentage: 100,
        recordsWritten: 1000
      });

      const response = await request(app)
        .get('/progress')
        .expect(200);

      expect(response.body).toEqual({
        percentage: 100,
        recordsWritten: 1000
      });
    });

    it('should return 500 on error', async () => {
      getProgress.mockImplementation(() => {
        throw new Error('Progress error');
      });

      const response = await request(app)
        .get('/progress')
        .expect(500);

      expect(response.body.error).toBe('Internal server error');
    });
  });
});
