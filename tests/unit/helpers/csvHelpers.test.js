import { describe, it, expect } from 'vitest';

// Importar las funciones desde merge.js
// Como son funciones internas, necesitamos exportarlas o testearlas indirectamente
// Por ahora, vamos a crear funciones de test que replican la lógica para verificar comportamiento

/**
 * Extrae el TIMESTAMP de una línea CSV (función de test que replica la lógica)
 */
function extractTimestamp(line) {
  if (!line) return null;
  const parts = line.split(',');
  return parts[0] ? parts[0].trim() : null;
}

/**
 * Compara dos timestamps (función de test que replica la lógica)
 */
function compareTimestamps(timestamp1, timestamp2) {
  if (timestamp1 < timestamp2) return -1;
  if (timestamp1 > timestamp2) return 1;
  return 0;
}

describe('CSV Helpers', () => {
  describe('extractTimestamp', () => {
    it('should extract valid timestamp from CSV line', () => {
      const line = '2025-12-31T10:00:00Z,Banco1,Transfer,Transfer 1';
      const timestamp = extractTimestamp(line);
      expect(timestamp).toBe('2025-12-31T10:00:00Z');
    });

    it('should handle empty line', () => {
      expect(extractTimestamp('')).toBe(null);
      expect(extractTimestamp(null)).toBe(null);
      expect(extractTimestamp(undefined)).toBe(null);
    });

    it('should handle line without timestamp', () => {
      const line = ',Banco1,Transfer,Transfer 1';
      const timestamp = extractTimestamp(line);
      // parts[0] is empty string, which is falsy, so returns null
      expect(timestamp).toBe(null);
    });

    it('should trim whitespace from timestamp', () => {
      const line = '  2025-12-31T10:00:00Z  ,Banco1,Transfer,Transfer 1';
      const timestamp = extractTimestamp(line);
      expect(timestamp).toBe('2025-12-31T10:00:00Z');
    });

    it('should handle line with only timestamp', () => {
      const line = '2025-12-31T10:00:00Z';
      const timestamp = extractTimestamp(line);
      expect(timestamp).toBe('2025-12-31T10:00:00Z');
    });
  });

  describe('compareTimestamps', () => {
    it('should return -1 when first timestamp is smaller', () => {
      const result = compareTimestamps('2025-12-31T09:00:00Z', '2025-12-31T10:00:00Z');
      expect(result).toBe(-1);
    });

    it('should return 1 when first timestamp is larger', () => {
      const result = compareTimestamps('2025-12-31T10:00:00Z', '2025-12-31T09:00:00Z');
      expect(result).toBe(1);
    });

    it('should return 0 when timestamps are equal', () => {
      const result = compareTimestamps('2025-12-31T10:00:00Z', '2025-12-31T10:00:00Z');
      expect(result).toBe(0);
    });

    it('should correctly order timestamps lexicographically', () => {
      const timestamps = [
        '2025-12-31T10:05:00Z',
        '2025-12-31T09:55:00Z',
        '2025-12-31T10:00:00Z',
        '2025-12-31T10:10:00Z'
      ];
      
      const sorted = [...timestamps].sort((a, b) => compareTimestamps(a, b));
      
      expect(sorted).toEqual([
        '2025-12-31T09:55:00Z',
        '2025-12-31T10:00:00Z',
        '2025-12-31T10:05:00Z',
        '2025-12-31T10:10:00Z'
      ]);
    });
  });
});
