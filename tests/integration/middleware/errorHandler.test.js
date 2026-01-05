import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import { createApp } from '../../../src/app.js';
import { errorHandler, notFoundHandler } from '../../../src/middleware/errorHandler.js';
import { setupSwagger } from '../../../docs/swagger.js';
import { setupRoutes } from '../../../src/routes/index.js';

// Mock logger para verificar llamadas
vi.mock('../../../src/utils/logger.js', () => ({
  error: vi.fn(),
  info: vi.fn(),
  warn: vi.fn()
}));

import { error } from '../../../src/utils/logger.js';

/**
 * Crea una app de prueba con rutas personalizadas antes de montar error handlers
 * @param {Function[]} routeHandlers - Array de funciones que agregan rutas al app
 * @returns {express.Application} App configurada
 */
function createTestAppWithRoutes(routeHandlers = []) {
  const testApp = express();
  testApp.use(express.json());
  setupSwagger(testApp);
  setupRoutes(testApp);
  
  // Agregar rutas de prueba antes de los error handlers
  routeHandlers.forEach(handler => handler(testApp));
  
  // Montar error handlers al final
  testApp.use(notFoundHandler);
  testApp.use(errorHandler);
  
  return testApp;
}

describe('Error Handler Middleware', () => {
  let app;
  let originalEnv;

  beforeEach(() => {
    app = createApp();
    originalEnv = process.env.NODE_ENV;
  });

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    vi.clearAllMocks();
  });

  describe('notFoundHandler', () => {
    it('should return 404 for non-existent routes', async () => {
      const response = await request(app)
        .get('/nonexistent-route')
        .expect(404);

      expect(response.body.error).toContain('not found');
      expect(response.body.error).toContain('GET');
      expect(response.body.error).toContain('/nonexistent-route');
    });

    it('should include HTTP method in the error message', async () => {
      const response = await request(app)
        .post('/some/random/path')
        .expect(404);

      expect(response.body.error).toContain('POST');
      expect(response.body.error).toContain('/some/random/path');
    });

    it('should include path in the error message', async () => {
      const response = await request(app)
        .get('/api/v1/users/123')
        .expect(404);

      expect(response.body.error).toBe('Route GET /api/v1/users/123 not found');
    });

    it('should work with different HTTP methods', async () => {
      const methods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];
      
      for (const method of methods) {
        const response = await request(app)
          [method.toLowerCase()]('/test-route')
          .expect(404);

        expect(response.body.error).toContain(method);
        expect(response.body.error).toContain('/test-route');
      }
    });
  });

  describe('errorHandler', () => {
    it('should handle errors without statusCode (default 500)', async () => {
      const testApp = createTestAppWithRoutes([
        (app) => {
          app.get('/test-error', (req, res, next) => {
            next(new Error('Test error message'));
          });
        }
      ]);

      const response = await request(testApp)
        .get('/test-error')
        .expect(500);

      expect(response.body.error).toBe('Test error message');
      expect(error).toHaveBeenCalledWith(
        'API',
        'Unhandled error',
        expect.any(Error),
        expect.objectContaining({
          route: '/test-error',
          method: 'GET',
          statusCode: 500
        })
      );
    });

    it('should use custom statusCode from error', async () => {
      const testApp = createTestAppWithRoutes([
        (app) => {
          app.get('/test-400', (req, res, next) => {
            const err = new Error('Bad request');
            err.statusCode = 400;
            next(err);
          });
        }
      ]);

      const response = await request(testApp)
        .get('/test-400')
        .expect(400);

      expect(response.body.error).toBe('Bad request');
      expect(error).toHaveBeenCalledWith(
        'API',
        'Unhandled error',
        expect.any(Error),
        expect.objectContaining({
          route: '/test-400',
          method: 'GET',
          statusCode: 400
        })
      );
    });

    it('should use default message when error has no message', async () => {
      const testApp = createTestAppWithRoutes([
        (app) => {
          app.get('/test-no-message', (req, res, next) => {
            const err = new Error();
            err.message = '';
            next(err);
          });
        }
      ]);

      const response = await request(testApp)
        .get('/test-no-message')
        .expect(500);

      expect(response.body.error).toBe('Internal server error');
    });

    it('should include stack trace in development mode', async () => {
      process.env.NODE_ENV = 'development';

      const testApp = createTestAppWithRoutes([
        (app) => {
          app.get('/test-stack', (req, res, next) => {
            next(new Error('Test error'));
          });
        }
      ]);

      const response = await request(testApp)
        .get('/test-stack')
        .expect(500);

      expect(response.body.error).toBe('Test error');
      expect(response.body.stack).toBeDefined();
      expect(typeof response.body.stack).toBe('string');
    });

    it('should not include stack trace in production mode', async () => {
      process.env.NODE_ENV = 'production';

      const testApp = createTestAppWithRoutes([
        (app) => {
          app.get('/test-no-stack', (req, res, next) => {
            next(new Error('Test error'));
          });
        }
      ]);

      const response = await request(testApp)
        .get('/test-no-stack')
        .expect(500);

      expect(response.body.error).toBe('Test error');
      expect(response.body.stack).toBeUndefined();
    });

    it('should call logger with correct information', async () => {
      const testError = new Error('Logger test error');
      testError.statusCode = 403;

      const testApp = createTestAppWithRoutes([
        (app) => {
          app.get('/test-logger', (req, res, next) => {
            next(testError);
          });
        }
      ]);

      await request(testApp)
        .get('/test-logger')
        .expect(403);

      expect(error).toHaveBeenCalledWith(
        'API',
        'Unhandled error',
        testError,
        {
          route: '/test-logger',
          method: 'GET',
          statusCode: 403
        }
      );
    });

    it('should handle errors with different status codes', async () => {
      const statusCodes = [400, 401, 403, 404, 500, 503];
      
      for (const statusCode of statusCodes) {
        const testApp = createTestAppWithRoutes([
          (app) => {
            app.get(`/test-${statusCode}`, (req, res, next) => {
              const err = new Error(`Error ${statusCode}`);
              err.statusCode = statusCode;
              next(err);
            });
          }
        ]);

        const response = await request(testApp)
          .get(`/test-${statusCode}`)
          .expect(statusCode);

        expect(response.body.error).toBe(`Error ${statusCode}`);
      }
    });
  });
});
