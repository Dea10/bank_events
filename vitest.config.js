import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'tests/',
        '**/*.test.js',
        '**/__mocks__/**',
        'docs/',
        'data/',
        'output/',
        'logs/'
      ]
    },
    include: ['tests/**/*.test.js'],
    exclude: ['node_modules/', 'dist/', 'build/']
  }
});
