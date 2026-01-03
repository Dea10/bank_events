/**
 * Configuración centralizada de constantes de la aplicación
 */
export const config = {
  // Configuración del servidor
  PORT: process.env.PORT || 3000,
  
  // Directorios de archivos
  DATA_DIR: 'data',
  OUTPUT_DIR: 'output',
  
  // Configuración por defecto
  DEFAULT_OUTPUT: 'merged.csv'
};

