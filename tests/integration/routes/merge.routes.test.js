import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../src/app.js';

// Mock controllers to verify routes are mounted
vi.mock('../../../src/controllers/merge.controller.js', () => ({
  MergeController: {
    startMerge: vi.fn((req, res) => {
      res.status(200).json({ message: 'Mocked merge response' });
    })
  }
}));

describe('Merge Routes', () => {
  let app;

  beforeEach(() => {
    app = createApp();
  });

  it('should mount POST /merge route', async () => {
    const response = await request(app)
      .post('/merge')
      .send({
        files: ['banco1.csv'],
        output: 'test.csv'
      })
      .expect(200);

    expect(response.body.message).toBe('Mocked merge response');
  });

  it('should handle JSON body parsing', async () => {
    const response = await request(app)
      .post('/merge')
      .set('Content-Type', 'application/json')
      .send({
        files: ['banco1.csv']
      })
      .expect(200);

    expect(response.body).toBeDefined();
  });
});
