import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, relative } from "node:path";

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
    const markerName = "synthetic-marker.txt";
    const privateWatchMarkerName = "private-watch-marker.html";
    const importedWatchMarkerName = "imported-watch-marker.html";
    const publicWatchMarkerName = "public-watch-marker.html";
    let privateDirectory: string | undefined;
    let importedDirectory: string | undefined;
    let mixedCasePrivateDirectory: string | undefined;
    let mixedCaseImportedDirectory: string | undefined;
    let publicControlDirectory: string | undefined;
    let watchFixtureDirectory: string | undefined;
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
      watchFixtureDirectory = await mkdtemp(join(projectRoot, "backtest-trace-watch-fixture-"));
      mixedCasePrivateDirectory = join(watchFixtureDirectory, "data", "Private");
      mixedCaseImportedDirectory = join(watchFixtureDirectory, "data", "IMPORTED");
      publicControlDirectory = join(watchFixtureDirectory, "public");
      cacheDirectory = await mkdtemp(join(tmpdir(), "backtest-trace-vite-cache-"));

      await Promise.all([
        mkdir(mixedCasePrivateDirectory, { recursive: true }),
        mkdir(mixedCaseImportedDirectory, { recursive: true }),
        mkdir(publicControlDirectory, { recursive: true }),
      ]);

      await Promise.all([
        writeFile(join(privateDirectory, markerName), "synthetic private marker\n", "utf8"),
        writeFile(join(importedDirectory, markerName), "synthetic imported marker\n", "utf8"),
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
      const activeServer = server;

      expect(basename(activeServer.config.cacheDir)).toBe(basename(cacheDirectory));

      const normalizePath = (path: string) => path.replaceAll("\\", "/").toLowerCase();
      const normalizedPublicDirectory = normalizePath(publicControlDirectory);
      const isPublicControlWatched = () =>
        Object.keys(activeServer.watcher.getWatched()).some(
          (directory) => normalizePath(directory) === normalizedPublicDirectory,
        );
      const watcherReady = new Promise<void>((resolve, reject) => {
        let settled = false;
        const finish = () => {
          if (settled) {
            return;
          }
          settled = true;
          clearTimeout(timeout);
          activeServer.watcher.off("ready", finish);
          resolve();
        };
        const timeout = setTimeout(() => {
          if (settled) {
            return;
          }
          settled = true;
          activeServer.watcher.off("ready", finish);
          reject(new Error("Vite watcher did not become ready for the public control directory"));
        }, 5_000);
        activeServer.watcher.once("ready", finish);
        if (isPublicControlWatched()) {
          finish();
        }
      });

      await Promise.all([activeServer.listen(), watcherReady]);

      const watchedEntries = Object.entries(activeServer.watcher.getWatched());
      const publicControlEntry = watchedEntries.find(
        ([directory]) => normalizePath(directory) === normalizedPublicDirectory,
      );
      expect(publicControlEntry?.[1]).toContain(publicWatchMarkerName);

      const normalizedPrivateDirectories = [
        normalizePath(mixedCasePrivateDirectory),
        normalizePath(mixedCaseImportedDirectory),
      ];
      const normalizedWatchedDirectories = watchedEntries.map(([directory]) =>
        normalizePath(directory),
      );
      for (const privateDirectoryPath of normalizedPrivateDirectories) {
        expect(
          normalizedWatchedDirectories.some(
            (watchedDirectory) =>
              watchedDirectory === privateDirectoryPath ||
              watchedDirectory.startsWith(`${privateDirectoryPath}/`),
          ),
        ).toBe(false);
      }

      const address = activeServer.httpServer?.address();
      if (!address || typeof address === "string") {
        throw new Error("Vite test server did not expose a TCP port");
      }

      const baseUrl = `http://127.0.0.1:${address.port}`;
      const privatePath = `data/private/${basename(privateDirectory)}/${markerName}`;
      const importedPath = `data/imported/${basename(importedDirectory)}/${markerName}`;
      const mixedPrivatePath = `${relative(projectRoot, mixedCasePrivateDirectory).replaceAll("\\", "/")}/${privateWatchMarkerName}`;
      const mixedImportedPath = `${relative(projectRoot, mixedCaseImportedDirectory).replaceAll("\\", "/")}/${importedWatchMarkerName}`;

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
        watchFixtureDirectory
          ? rm(watchFixtureDirectory, {
              recursive: true,
              force: true,
              maxRetries: 5,
              retryDelay: 50,
            })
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
    if (watchFixtureDirectory) {
      await expect(access(watchFixtureDirectory)).rejects.toMatchObject({ code: "ENOENT" });
    }
  });
});
