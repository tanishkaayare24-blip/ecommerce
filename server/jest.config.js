module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  globalSetup: '<rootDir>/tests/globalSetup.js',
  setupFiles: ['<rootDir>/tests/setupEnv.js'],
  testTimeout: 30000,
  collectCoverageFrom: ['src/services/**/*.js', 'src/middleware/**/*.js', 'src/utils/**/*.js'],
  coverageReporters: ['text-summary', 'text', 'lcov'],
};
