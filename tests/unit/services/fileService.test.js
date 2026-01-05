import { describe, it, expect, beforeEach, vi } from 'vitest';
import { FileService } from '../../../src/services/fileService.js';
import { vol } from 'memfs';
import fs from 'fs';

// Mock fs module with memfs
vi.mock('fs', async () => {
  const { fs } = await import('memfs');
  return {
    default: fs,
    ...fs
  };
});

vi.mock('node:fs', async () => {
  const { fs } = await import('memfs');
  return {
    default: fs,
    ...fs
  };
});

describe('FileService', () => {
  beforeEach(() => {
    vol.reset();
  });

  describe('getCsvFilesFromDataDir', () => {
    it('should return only CSV files', async () => {
      vol.fromJSON({
        'data/banco1.csv': 'header\nline1',
        'data/banco2.csv': 'header\nline1',
        'data/readme.txt': 'some text',
        'data/config.json': '{}'
      });

      const files = await FileService.getCsvFilesFromDataDir();
      
      expect(files).toHaveLength(2);
      expect(files).toContain('banco1.csv');
      expect(files).toContain('banco2.csv');
      expect(files).not.toContain('readme.txt');
      expect(files).not.toContain('config.json');
    });

    it('should filter files case-insensitively', async () => {
      vol.fromJSON({
        'data/BANCO1.CSV': 'header\nline1',
        'data/banco2.Csv': 'header\nline1',
        'data/banco3.csv': 'header\nline1'
      });

      const files = await FileService.getCsvFilesFromDataDir();
      
      expect(files).toHaveLength(3);
      expect(files).toContain('BANCO1.CSV');
      expect(files).toContain('banco2.Csv');
      expect(files).toContain('banco3.csv');
    });

    it('should return empty array for empty directory', async () => {
      vol.mkdirSync('data', { recursive: true });

      const files = await FileService.getCsvFilesFromDataDir();
      
      expect(files).toEqual([]);
    });

    it('should return empty array when directory does not exist', async () => {
      const files = await FileService.getCsvFilesFromDataDir();
      
      expect(files).toEqual([]);
    });

    it('should handle errors gracefully and return empty array', async () => {
      // Use vi.spyOn to mock fs.promises.readdir to throw an error
      const readdirSpy = vi.spyOn(fs.promises, 'readdir').mockRejectedValue(new Error('Permission denied'));

      const files = await FileService.getCsvFilesFromDataDir();
      
      expect(files).toEqual([]);
      
      // Restore
      readdirSpy.mockRestore();
    });

    it('should ignore subdirectories', async () => {
      vol.fromJSON({
        'data/banco1.csv': 'header\nline1',
        'data/subdir/banco2.csv': 'header\nline1'
      });

      const files = await FileService.getCsvFilesFromDataDir();
      
      expect(files).toHaveLength(1);
      expect(files).toContain('banco1.csv');
      expect(files).not.toContain('subdir');
    });
  });
});
