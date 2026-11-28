import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

import { createServer } from "vite";
import { describe, expect, it } from "vitest";

import config from "../vite.config";

describe("Vite development-server boundaries", () => {
  it("denies and ignores private data paths while retaining Vite sensitive-file defaults", () => {
    const denyPatterns = config.server?.fs?.deny;
    const ignoredWatchPatterns = config.server?.watch?.ignored;

    expect(denyPatterns).toEqual(
      expect.arrayContaining([
        ".env",
        ".env.*",
        "*.{crt,pem,key,p12,pfx,cer,der}",
        ".npmrc",
        ".yarnrc.yml",
        "**/.git/**",
        "**/data/imported/**",
        "**/data/private/**",
      ]),
    );
    expect(ignoredWatchPatterns).toEqual(
      expect.arrayContaining(["**/data/imported/**", "**/data/private/**"]),
    );
  });

  it("serves the app but refuses synthetic files in both private data directories", async () => {
    const projectRoot = process.cwd();
    const privateRoot = join(projectRoot, "data", "private");
    const importedRoot = join(projectRoot, "data", "imported");
    const markerName = "synthetic-marker.txt";
    let privateDirectory: string | undefined;
    let importedDirectory: string | undefined;
    let cacheDirectory: string | undefined;
    let server: Awaited<ReturnType<typeof createServer>> | undefined;
    let testFailed = false;
    let testFailure: unknown;
    let cleanupFailure: PromiseRejectedResult | undefined;

    try {
      await Promise.all([
        mkdir(privateRoot, { recursive: true }),
        mkdir(importedRoot, { recursive: true }),
      ]);

      privateDirectory = await mkdtemp(join(privateRoot, "backtest-trace-test-"));
      importedDirectory = await mkdtemp(join(importedRoot, "backtest-trace-test-"));
      cacheDirectory = await mkdtemp(join(tmpdir(), "backtest-trace-vite-cache-"));

      await Promise.all([
        writeFile(join(privateDirectory, markerName), "synthetic private marker\n", "utf8"),
        writeFile(join(importedDirectory, markerName), "synthetic imported marker\n", "utf8"),
      ]);

      server = await createServer({
        ...config,
        cacheDir: cacheDirectory,
        configFile: false,
        logLevel: "silent",
        optimizeDeps: {
          noDiscovery: true,
        },
        server: {
          ...config.server,
          host: "127.0.0.1",
          port: 0,
          strictPort: false,
        },
      });

      expect(basename(server.config.cacheDir)).toBe(basename(cacheDirectory));

      await server.listen();

      const address = server.httpServer?.address();
      if (!address || typeof address === "string") {
        throw new Error("Vite test server did not expose a TCP port");
      }

      const baseUrl = `http://127.0.0.1:${address.port}`;
      const privatePath = `data/private/${basename(privateDirectory)}/${markerName}`;
      const importedPath = `data/imported/${basename(importedDirectory)}/${markerName}`;

      const [appResponse, privateResponse, importedResponse] = await Promise.all([
        fetch(`${baseUrl}/`),
        fetch(`${baseUrl}/${privatePath}`),
        fetch(`${baseUrl}/${importedPath}`),
      ]);

      expect(appResponse.status).toBe(200);
      expect(privateResponse.status).toBe(403);
      expect(importedResponse.status).toBe(403);
    } catch (error) {
      testFailed = true;
      testFailure = error;
    } finally {
      const shutdownResults = await Promise.allSettled([server?.close() ?? Promise.resolve()]);
      const directoryCleanupResults = await Promise.allSettled([
        privateDirectory
          ? rm(privateDirectory, { recursive: true, force: true })
          : Promise.resolve(),
        importedDirectory
          ? rm(importedDirectory, { recursive: true, force: true })
          : Promise.resolve(),
        cacheDirectory ? rm(cacheDirectory, { recursive: true, force: true }) : Promise.resolve(),
      ]);
      cleanupFailure = [...shutdownResults, ...directoryCleanupResults].find(
        (result): result is PromiseRejectedResult => result.status === "rejected",
      );
    }

    if (testFailed) {
      throw testFailure;
    }
    if (cleanupFailure) {
      throw cleanupFailure.reason;
    }
    if (cacheDirectory) {
      await expect(access(cacheDirectory)).rejects.toMatchObject({ code: "ENOENT" });
    }
  });
});
