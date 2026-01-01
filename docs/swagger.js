import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Banks CSV Merge API',
      version: '1.0.0',
      description: 'API para merge incremental de archivos CSV de bancos ordenados por TIMESTAMP',
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Servidor de desarrollo',
      },
    ],
  },
  apis: ['./index.js'], // Ruta a los archivos con comentarios Swagger
};

const swaggerSpec = swaggerJsdoc(options);

export function setupSwagger(app) {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  console.log(`📚 Documentación Swagger disponible en http://localhost:3000/api-docs`);
}

