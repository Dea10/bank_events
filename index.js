import { createApp } from './src/app.js';
import { config } from './src/config/constants.js';
import { info } from './src/utils/logger.js';

// Crear aplicación Express
const app = createApp();

// Iniciar servidor
app.listen(config.PORT, () => {
  // Log de inicio de servidor
  info('SERVER', 'Server started on port', { Port: config.PORT });
  
  console.log(`Servidor corriendo en http://localhost:${config.PORT}`);
  console.log('Endpoints disponibles:');
  console.log(`  POST http://localhost:${config.PORT}/merge`);
  console.log(`  GET  http://localhost:${config.PORT}/progress`);
  console.log(`  GET  http://localhost:${config.PORT}/api-docs`);
  console.log('');
  console.log('Para iniciar el merge, llama al endpoint POST /merge');
  console.log('Si no especificas archivos, se tomarán automáticamente todos los CSV de data/');
});
