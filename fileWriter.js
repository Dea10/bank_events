import fs from 'fs';

/**
 * Crea un writer para escribir en un archivo CSV
 * @param {string} outputPath - Ruta del archivo de salida
 * @returns {{ writeLine: (line: string) => void, close: () => void }}
 */
export function createFileWriter(outputPath) {
  const writeStream = fs.createWriteStream(outputPath);
  
  return {
    /**
     * Escribe una línea en el archivo
     * @param {string} line - Línea a escribir (sin newline, se agrega automáticamente)
     */
    writeLine(line) {
      writeStream.write(line + '\n');
    },
    
    /**
     * Cierra el stream de escritura
     */
    close() {
      return new Promise((resolve, reject) => {
        writeStream.end((error) => {
          if (error) {
            reject(error);
          } else {
            resolve();
          }
        });
      });
    }
  };
}

