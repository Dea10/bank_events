import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../src/app.js';

// Mock controllers
vi.mock('../../../src/controllers/progress.controller.js', () => ({
  ProgressController: {
    getProgress: vi.fn((req, res) => {
      res.status(200).json({ percentage: 50, recordsWritten: 100 });
    })
  }
}));

describe('Progress Routes', () => {
  let app;

  beforeEach(() => {
    app = createApp();
  });

  it('should mount GET /progress route', async () => {
    const response = await request(app)
      .get('/progress')
      .expect(200);

    expect(response.body).toEqual({
      percentage: 50,
      recordsWritten: 100
    });
  });

  it('should return JSON response', async () => {
    const response = await request(app)
      .get('/progress')
      .expect(200)
      .expect('Content-Type', /json/);

    expect(response.body).toHaveProperty('percentage');
    expect(response.body).toHaveProperty('recordsWritten');
  });
});
