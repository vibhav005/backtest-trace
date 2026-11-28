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
    const ignoredWatchMatchers = Array.isArray(ignoredWatchPatterns)
      ? ignoredWatchPatterns
      : ignoredWatchPatterns
        ? [ignoredWatchPatterns]
        : [];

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
    expect(
      ignoredWatchMatchers.some(
        (pattern) =>
          pattern instanceof RegExp &&
          pattern.ignoreCase &&
          pattern.test("C:/project/data/Private/account-report.html") &&
          pattern.test("C:/project/data/IMPORTED/broker-export.csv"),
      ),
    ).toBe(true);
  });

  it("serves the app but refuses synthetic files in both private data directories", async () => {
    const projectRoot = process.cwd();
    const privateRoot = join(projectRoot, "data", "private");
    const importedRoot = join(projectRoot, "data", "imported");
    const mixedCasePrivateRoot = join(projectRoot, "data", "Private");
    const mixedCaseImportedRoot = join(projectRoot, "data", "IMPORTED");
    const markerName = "synthetic-marker.txt";
    const privateWatchMarkerName = "private-watch-marker.html";
    const importedWatchMarkerName = "imported-watch-marker.html";
    const publicWatchMarkerName = "public-watch-marker.html";
    let privateDirectory: string | undefined;
    let importedDirectory: string | undefined;
    let mixedCasePrivateDirectory: string | undefined;
    let mixedCaseImportedDirectory: string | undefined;
    let publicControlDirectory: string | undefined;
    let cacheDirectory: string | undefined;
    let server: Awaited<ReturnType<typeof createServer>> | undefined;
    let testFailed = false;
    let testFailure: unknown;
    let cleanupFailure: PromiseRejectedResult | undefined;

    try {
      await Promise.all([
        mkdir(privateRoot, { recursive: true }),
        mkdir(importedRoot, { recursive: true }),
        mkdir(mixedCasePrivateRoot, { recursive: true }),
        mkdir(mixedCaseImportedRoot, { recursive: true }),
      ]);

      privateDirectory = await mkdtemp(join(privateRoot, "backtest-trace-test-"));
      importedDirectory = await mkdtemp(join(importedRoot, "backtest-trace-test-"));
      mixedCasePrivateDirectory = await mkdtemp(join(mixedCasePrivateRoot, "backtest-trace-test-"));
      mixedCaseImportedDirectory = await mkdtemp(
        join(mixedCaseImportedRoot, "backtest-trace-test-"),
      );
      publicControlDirectory = await mkdtemp(join(projectRoot, "backtest-trace-watch-control-"));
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

      const watcherEvents: string[] = [];
      let resolvePublicControl: (() => void) | undefined;
      let controlTimeout: ReturnType<typeof setTimeout> | undefined;
      const publicControlObserved = new Promise<void>((resolve, reject) => {
        resolvePublicControl = resolve;
        controlTimeout = setTimeout(
          () => reject(new Error("Vite watcher did not observe the public control file")),
          5_000,
        );
      });
      const watcherListener = (_eventName: string, path: string) => {
        watcherEvents.push(path);
        if (basename(path) === publicWatchMarkerName) {
          if (controlTimeout) {
            clearTimeout(controlTimeout);
          }
          resolvePublicControl?.();
        }
      };
      server.watcher.on("all", watcherListener);

      try {
        await Promise.all([
          writeFile(
            join(mixedCasePrivateDirectory, privateWatchMarkerName),
            "synthetic mixed-case private marker\n",
            "utf8",
          ),
          writeFile(
            join(mixedCaseImportedDirectory, importedWatchMarkerName),
            "synthetic mixed-case imported marker\n",
            "utf8",
          ),
          writeFile(
            join(publicControlDirectory, publicWatchMarkerName),
            "synthetic public watcher control\n",
            "utf8",
          ),
        ]);
        await publicControlObserved;
        await new Promise((resolve) => setTimeout(resolve, 100));
      } finally {
        if (controlTimeout) {
          clearTimeout(controlTimeout);
        }
        server.watcher.off("all", watcherListener);
      }

      const watchedBasenames = watcherEvents.map((path) => basename(path));
      expect(watchedBasenames).toContain(publicWatchMarkerName);
      expect(watchedBasenames).not.toContain(privateWatchMarkerName);
      expect(watchedBasenames).not.toContain(importedWatchMarkerName);

      const address = server.httpServer?.address();
      if (!address || typeof address === "string") {
        throw new Error("Vite test server did not expose a TCP port");
      }

      const baseUrl = `http://127.0.0.1:${address.port}`;
      const privatePath = `data/private/${basename(privateDirectory)}/${markerName}`;
      const importedPath = `data/imported/${basename(importedDirectory)}/${markerName}`;
      const mixedPrivatePath = `data/Private/${basename(mixedCasePrivateDirectory)}/${privateWatchMarkerName}`;
      const mixedImportedPath = `data/IMPORTED/${basename(mixedCaseImportedDirectory)}/${importedWatchMarkerName}`;

      const [
        appResponse,
        privateResponse,
        importedResponse,
        mixedPrivateResponse,
        mixedImportedResponse,
      ] = await Promise.all([
        fetch(`${baseUrl}/`),
        fetch(`${baseUrl}/${privatePath}`),
        fetch(`${baseUrl}/${importedPath}`),
        fetch(`${baseUrl}/${mixedPrivatePath}`),
        fetch(`${baseUrl}/${mixedImportedPath}`),
      ]);

      expect(appResponse.status).toBe(200);
      expect(privateResponse.status).toBe(403);
      expect(importedResponse.status).toBe(403);
      expect(mixedPrivateResponse.status).toBe(403);
      expect(mixedImportedResponse.status).toBe(403);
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
        mixedCasePrivateDirectory
          ? rm(mixedCasePrivateDirectory, { recursive: true, force: true })
          : Promise.resolve(),
        mixedCaseImportedDirectory
          ? rm(mixedCaseImportedDirectory, { recursive: true, force: true })
          : Promise.resolve(),
        publicControlDirectory
          ? rm(publicControlDirectory, { recursive: true, force: true })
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
