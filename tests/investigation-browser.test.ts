import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createServer, type ViteDevServer } from "vite";
import { afterEach, describe, expect, it } from "vitest";

import { createSyntheticDemo } from "../src/fixtures";
import { importAuditPackage } from "../src/storage";

interface CdpTarget {
  readonly webSocketDebuggerUrl: string;
}

interface CdpClient {
  readonly send: (method: string, params?: Readonly<Record<string, unknown>>) => Promise<unknown>;
  readonly close: () => void;
}

const chromeCandidates = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter((candidate): candidate is string => Boolean(candidate));

function installedChrome(): string {
  const chrome = chromeCandidates.find(existsSync);
  if (!chrome) throw new Error("Chrome is required for the investigation browser journey.");
  return chrome;
}

function devtoolsUrl(process: ChildProcessWithoutNullStreams): Promise<string> {
  return new Promise((resolve, reject) => {
    let stderr = "";
    const timeout = setTimeout(() => reject(new Error(`Chrome did not start. ${stderr}`)), 10_000);
    process.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match?.[1]) {
        clearTimeout(timeout);
        resolve(match[1]);
      }
    });
    process.once("exit", (code) => {
      clearTimeout(timeout);
      reject(new Error(`Chrome exited before DevTools was ready (${code}). ${stderr}`));
    });
  });
}

async function connectCdp(url: string): Promise<CdpClient> {
  const socket = new WebSocket(url);
  await new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => resolve(), { once: true });
    socket.addEventListener("error", () => reject(new Error("CDP connection failed.")), {
      once: true,
    });
  });
  let nextId = 0;
  const pending = new Map<
    number,
    { readonly resolve: (value: unknown) => void; readonly reject: (reason: Error) => void }
  >();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data)) as {
      readonly id?: number;
      readonly result?: unknown;
      readonly error?: { readonly message: string };
    };
    if (message.id === undefined) return;
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.error) request.reject(new Error(message.error.message));
    else request.resolve(message.result);
  });
  return {
    send(method, params = {}) {
      nextId += 1;
      const id = nextId;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    close: () => socket.close(),
  };
}

async function evaluate(client: CdpClient, expression: string): Promise<unknown> {
  const response = (await client.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  })) as { readonly result: { readonly value?: unknown }; readonly exceptionDetails?: unknown };
  if (response.exceptionDetails) throw new Error(`Browser evaluation failed: ${expression}`);
  return response.result.value;
}

async function waitFor(
  client: CdpClient,
  expression: string,
  timeoutMilliseconds = 10_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMilliseconds;
  while (Date.now() < deadline) {
    if (await evaluate(client, expression)) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const pageText = await evaluate(client, "document.body?.innerText?.slice(0, 4000)");
  throw new Error(`Browser condition timed out: ${expression}\n${String(pageText)}`);
}

describe("investigation desk browser journey", () => {
  let server: ViteDevServer | undefined;
  let chrome: ChildProcessWithoutNullStreams | undefined;
  let client: CdpClient | undefined;
  let temporaryDirectory: string | undefined;

  afterEach(async () => {
    client?.close();
    if (chrome && chrome.exitCode === null) {
      chrome.kill();
      await new Promise<void>((resolve) => {
        chrome?.once("exit", () => resolve());
        setTimeout(resolve, 2_000);
      });
    }
    await server?.close();
    if (temporaryDirectory) {
      await rm(temporaryDirectory, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 100,
      });
    }
  });

  it("imports, replays, inspects, saves, reopens, and exports a synthetic receipt", async () => {
    temporaryDirectory = await mkdtemp(join(tmpdir(), "backtest-trace-browser-"));
    const fixturePath = join(temporaryDirectory, "synthetic-condor.json");
    await writeFile(
      fixturePath,
      JSON.stringify(createSyntheticDemo("iron-condor-lifecycle-v1")),
      "utf8",
    );

    server = await createServer({ logLevel: "silent", server: { host: "127.0.0.1", port: 0 } });
    await server.listen();
    const appUrl = server.resolvedUrls?.local[0];
    if (!appUrl) throw new Error("Vite did not expose a local URL.");

    const launchedChrome = spawn(
      installedChrome(),
      [
        "--headless=new",
        "--remote-debugging-port=0",
        `--user-data-dir=${join(temporaryDirectory, "profile")}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-gpu",
        "--disable-breakpad",
        "--disable-crash-reporter",
        "--no-sandbox",
        "about:blank",
      ],
      { stdio: "pipe" },
    );
    chrome = launchedChrome;
    const browserSocket = await devtoolsUrl(launchedChrome);
    const debugPort = new URL(browserSocket).port;
    const targetResponse = await fetch(
      `http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent(appUrl)}`,
      { method: "PUT" },
    );
    const target = (await targetResponse.json()) as CdpTarget;
    client = await connectCdp(target.webSocketDebuggerUrl);
    await client.send("Page.enable");
    await client.send("Runtime.enable");
    await client.send("Browser.setDownloadBehavior", {
      behavior: "allow",
      downloadPath: temporaryDirectory,
      eventsEnabled: true,
    });
    await waitFor(
      client,
      "document.readyState === 'complete' && Boolean(document.querySelector('h1'))",
    );

    const documentNode = (await client.send("DOM.getDocument")) as {
      readonly root: { readonly nodeId: number };
    };
    const fileInput = (await client.send("DOM.querySelector", {
      nodeId: documentNode.root.nodeId,
      selector: 'input[type="file"]',
    })) as { readonly nodeId: number };
    await client.send("DOM.setFileInputFiles", { files: [fixturePath], nodeId: fileInput.nodeId });
    await waitFor(client, "document.body.textContent.includes('Local canonical JSON')");

    const setLabelledInput = (label: string, value: string) => `(() => {
      const labelNode = [...document.querySelectorAll('label')].find((node) => node.textContent?.includes(${JSON.stringify(label)}));
      const input = labelNode?.querySelector('input');
      if (!input) return false;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`;
    expect(await evaluate(client, setLabelledInput("Profit target", "50"))).toBe(true);
    expect(await evaluate(client, setLabelledInput("Stop loss", "100"))).toBe(true);
    await waitFor(
      client,
      "[...document.querySelectorAll('button')].some((button) => button.textContent.includes('Run replay') && !button.disabled)",
    );
    await evaluate(
      client,
      "[...document.querySelectorAll('button')].find((button) => button.textContent.includes('Run replay')).click()",
    );
    await waitFor(client, "document.body.textContent.includes('Single-expiry options receipt')");
    await waitFor(
      client,
      "[...document.querySelectorAll('button')].some((button) => button.textContent.includes('Save locally') && !button.disabled)",
    );
    expect(
      await evaluate(client, "document.body.textContent.includes('Modeled fill ledger')"),
    ).toBe(true);
    expect(
      await evaluate(client, "document.body.textContent.includes('Assumptions stay attached')"),
    ).toBe(true);

    await evaluate(
      client,
      "[...document.querySelectorAll('button')].find((button) => button.textContent.includes('Save locally')).click()",
    );
    await waitFor(client, "document.body.textContent.includes('Run saved locally')");
    await evaluate(
      client,
      "[...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Reopen').click()",
    );
    await waitFor(client, "document.body.textContent.includes('reopened local receipt')");
    const reopenedRunId = await evaluate(
      client,
      "document.querySelector('#history-receipt-title')?.textContent",
    );
    await evaluate(
      client,
      "[...document.querySelectorAll('.history-actions button')].find((button) => button.textContent.trim() === 'Export').click()",
    );

    const downloadDeadline = Date.now() + 10_000;
    let downloads: string[] = [];
    while (Date.now() < downloadDeadline) {
      downloads = (await readdir(temporaryDirectory)).filter((name) =>
        name.endsWith(".audit.json"),
      );
      if (downloads.length > 0) break;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    expect(downloads).toHaveLength(1);
    const downloaded = importAuditPackage(
      await readFile(join(temporaryDirectory, downloads[0] as string), "utf8"),
    );
    expect(downloaded.runId).toBe(reopenedRunId);
    expect(downloaded.strategy.kind).toBe("iron-condor");
    expect(downloaded.fills).toHaveLength(8);
  }, 30_000);
});
