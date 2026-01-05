import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mergeFiles } from '../../../src/services/merge.js';
import { vol } from 'memfs';

// Mock dependencies
vi.mock('../../../src/utils/fileReader.js', () => ({
  createFileReader: vi.fn()
}));

vi.mock('../../../src/utils/fileWriter.js', () => ({
  createFileWriter: vi.fn()
}));

vi.mock('../../../src/services/progress.js', () => ({
  initializeProgress: vi.fn().mockResolvedValue(undefined),
  updateProgress: vi.fn(),
  getProgress: vi.fn().mockReturnValue({ percentage: 100, recordsWritten: 3 })
}));

vi.mock('../../../src/utils/logger.js', () => ({
  info: vi.fn(),
  error: vi.fn(),
  warn: vi.fn()
}));

import { createFileReader } from '../../../src/utils/fileReader.js';
import { createFileWriter } from '../../../src/utils/fileWriter.js';
import { initializeProgress, updateProgress, getProgress } from '../../../src/services/progress.js';
import { info, error, warn } from '../../../src/utils/logger.js';

describe('Merge Service', () => {
  let mockWriter;
  let writtenLines;

  beforeEach(() => {
    writtenLines = [];
    mockWriter = {
      writeLine: vi.fn((line) => {
        writtenLines.push(line);
      }),
      close: vi.fn().mockResolvedValue(undefined)
    };
    
    createFileWriter.mockReturnValue(mockWriter);
    vi.clearAllMocks();
  });

  describe('mergeFiles', () => {
    it('should merge multiple files in timestamp order', async () => {
      // Create mock readers that return lines in specific order
      const reader1 = createMockReader([
        '2025-12-31T10:05:00Z,Banco1,Transfer,Transfer 1',
        '2025-12-31T10:10:00Z,Banco1,Cash,Disposal 1'
      ]);
      
      const reader2 = createMockReader([
        '2025-12-31T09:55:00Z,Banco2,Transfer,Transfer 2',
        '2025-12-31T10:00:00Z,Banco2,Transfer,Transfer 3'
      ]);

      createFileReader
        .mockReturnValueOnce(reader1)
        .mockReturnValueOnce(reader2);

      await mergeFiles(['file1.csv', 'file2.csv'], 'output.csv');

      // Should write lines in timestamp order
      expect(writtenLines).toEqual([
        '2025-12-31T09:55:00Z,Banco2,Transfer,Transfer 2',
        '2025-12-31T10:00:00Z,Banco2,Transfer,Transfer 3',
        '2025-12-31T10:05:00Z,Banco1,Transfer,Transfer 1',
        '2025-12-31T10:10:00Z,Banco1,Cash,Disposal 1'
      ]);

      expect(mockWriter.close).toHaveBeenCalled();
    });

    it('should always select minimum timestamp', async () => {
      const reader1 = createMockReader([
        '2025-12-31T10:00:00Z,Banco1,Event1',
        '2025-12-31T10:10:00Z,Banco1,Event2'
      ]);
      
      const reader2 = createMockReader([
        '2025-12-31T09:50:00Z,Banco2,Event3',
        '2025-12-31T10:05:00Z,Banco2,Event4'
      ]);

      createFileReader
        .mockReturnValueOnce(reader1)
        .mockReturnValueOnce(reader2);

      await mergeFiles(['file1.csv', 'file2.csv'], 'output.csv');

      // First should be 09:50:00, then 10:00:00, then 10:05:00, then 10:10:00
      expect(writtenLines[0]).toContain('2025-12-31T09:50:00Z');
      expect(writtenLines[1]).toContain('2025-12-31T10:00:00Z');
      expect(writtenLines[2]).toContain('2025-12-31T10:05:00Z');
      expect(writtenLines[3]).toContain('2025-12-31T10:10:00Z');
    });

    it('should handle files with different line counts', async () => {
      const reader1 = createMockReader([
        '2025-12-31T10:00:00Z,Banco1,Event1'
      ]);
      
      const reader2 = createMockReader([
        '2025-12-31T09:50:00Z,Banco2,Event2',
        '2025-12-31T10:05:00Z,Banco2,Event3',
        '2025-12-31T10:10:00Z,Banco2,Event4'
      ]);

      createFileReader
        .mockReturnValueOnce(reader1)
        .mockReturnValueOnce(reader2);

      await mergeFiles(['file1.csv', 'file2.csv'], 'output.csv');

      expect(writtenLines).toHaveLength(4);
      expect(mockWriter.close).toHaveBeenCalled();
    });

    it('should handle empty file (only header)', async () => {
      const reader1 = createMockReader([]);
      const reader2 = createMockReader([
        '2025-12-31T10:00:00Z,Banco2,Event1'
      ]);

      createFileReader
        .mockReturnValueOnce(reader1)
        .mockReturnValueOnce(reader2);

      await mergeFiles(['file1.csv', 'file2.csv'], 'output.csv');

      expect(writtenLines).toHaveLength(1);
      expect(writtenLines[0]).toContain('2025-12-31T10:00:00Z');
    });

    it('should update progress during merge', async () => {
      const reader1 = createMockReader([
        '2025-12-31T10:00:00Z,Banco1,Event1'
      ]);

      createFileReader.mockReturnValueOnce(reader1);

      await mergeFiles(['file1.csv'], 'output.csv');

      expect(updateProgress).toHaveBeenCalled();
      expect(initializeProgress).toHaveBeenCalledWith(['file1.csv']);
    });

    it('should log merge start and completion', async () => {
      const reader1 = createMockReader([
        '2025-12-31T10:00:00Z,Banco1,Event1'
      ]);

      createFileReader.mockReturnValueOnce(reader1);

      await mergeFiles(['file1.csv'], 'output.csv');

      expect(info).toHaveBeenCalledWith(
        'MERGE',
        'Starting merge',
        expect.objectContaining({
          Files: ['file1.csv'],
          Output: 'output.csv'
        })
      );

      expect(info).toHaveBeenCalledWith(
        'MERGE',
        'Merge completed',
        expect.any(Object)
      );
    });

    it('should handle lines without valid timestamp', async () => {
      const reader1 = createMockReader([
        '2025-12-31T10:00:00Z,Banco1,Event1',
        ',Banco1,Invalid' // No timestamp
      ]);
      
      const reader2 = createMockReader([
        '2025-12-31T09:50:00Z,Banco2,Event2'
      ]);

      createFileReader
        .mockReturnValueOnce(reader1)
        .mockReturnValueOnce(reader2);

      await mergeFiles(['file1.csv', 'file2.csv'], 'output.csv');

      // Should warn about invalid timestamp
      expect(warn).toHaveBeenCalledWith(
        'MERGE',
        'Line without valid timestamp',
        expect.any(Object)
      );

      // Should still write valid lines
      expect(writtenLines.length).toBeGreaterThan(0);
    });

    it('should close all readers when done', async () => {
      const reader1 = createMockReader(['2025-12-31T10:00:00Z,Banco1,Event1']);
      const reader2 = createMockReader(['2025-12-31T09:50:00Z,Banco2,Event2']);

      createFileReader
        .mockReturnValueOnce(reader1)
        .mockReturnValueOnce(reader2);

      await mergeFiles(['file1.csv', 'file2.csv'], 'output.csv');

      expect(reader1.close).toHaveBeenCalled();
      expect(reader2.close).toHaveBeenCalled();
    });
  });
});

// Helper function to create mock readers
function createMockReader(lines) {
  let currentIndex = 0;
  
  return {
    readLine: vi.fn().mockImplementation(async () => {
      if (currentIndex < lines.length) {
        return lines[currentIndex++];
      }
      return null;
    }),
    close: vi.fn()
  };
}
