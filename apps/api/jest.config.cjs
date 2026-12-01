module.exports = {
  testEnvironment: "node",
  extensionsToTreatAsEsm: [".ts"],
  testMatch: ["<rootDir>/test/**/*.spec.ts"],
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        useESM: true,
        tsconfig: {
          module: "ESNext",
          moduleResolution: "Bundler",
          target: "ES2022",
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          esModuleInterop: true,
          isolatedModules: false,
          types: ["node", "jest"],
        },
      },
    ],
  },
  moduleNameMapper: { "^(\\.{1,2}/.*)\\.js$": "$1" },
  collectCoverageFrom: ["src/**/*.ts", "!src/main.ts"],
  // Bộ test ESM (experimental-vm-modules) giữ module giữa các suite; chạy một
  // tiến trình sẽ hết heap. Tái khởi động worker khi vượt ngưỡng bộ nhớ.
  workerIdleMemoryLimit: "1GB",
}
