/**
 * Configuración centralizada de constantes de la aplicación
 */
export const config = {
  // Configuración del servidor
  PORT: process.env.PORT || 3000,
  
  // Directorios de archivos
  DATA_DIR: 'data',
  OUTPUT_DIR: 'output',
  CHECKPOINT_DIR: 'checkpoints',
  
  // Configuración por defecto
  DEFAULT_OUTPUT: 'merged.csv',
  
  // Configuración de checkpoints
  CHECKPOINT_INTERVAL: 1000 // Número de registros entre checkpoints
};

