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

interface AccessibilityNode {
  readonly ignored?: boolean;
  readonly role?: { readonly value?: unknown };
  readonly name?: { readonly value?: unknown };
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

async function horizontalOverflow(client: CdpClient): Promise<unknown> {
  return evaluate(
    client,
    `(() => {
      const viewport = document.documentElement.clientWidth;
      return [...document.querySelectorAll('body *')]
        .filter((node) => {
          const style = getComputedStyle(node);
          if (style.position === 'fixed' || style.display === 'none') return false;
          const box = node.getBoundingClientRect();
          if (!(box.width > 0 && (box.left < -1 || box.right > viewport + 1))) return false;

          let ancestor = node.parentElement;
          while (ancestor && ancestor !== document.body) {
            const ancestorStyle = getComputedStyle(ancestor);
            if (['auto', 'scroll', 'hidden', 'clip'].includes(ancestorStyle.overflowX)) {
              const ancestorBox = ancestor.getBoundingClientRect();
              if (ancestorBox.left >= -1 && ancestorBox.right <= viewport + 1) return false;
            }
            ancestor = ancestor.parentElement;
          }
          return true;
        })
        .map((node) => {
          const box = node.getBoundingClientRect();
          return {
            element: node.tagName.toLowerCase() + (node.id ? '#' + node.id : '') + (node.className ? '.' + String(node.className).trim().replace(/\\s+/g, '.') : ''),
            left: Math.round(box.left),
            right: Math.round(box.right),
            viewport,
          };
        });
    })()`,
  );
}

async function assertAccessibleControls(client: CdpClient): Promise<void> {
  await client.send("Accessibility.enable");
  const response = (await client.send("Accessibility.getFullAXTree")) as {
    readonly nodes: readonly AccessibilityNode[];
  };
  const controlRoles = new Set(["button", "checkbox", "combobox", "link", "radio", "textbox"]);
  const exposedControls = response.nodes.filter(
    (node) => !node.ignored && controlRoles.has(String(node.role?.value ?? "")),
  );
  expect(exposedControls.length).toBeGreaterThan(0);
  expect(
    exposedControls
      .filter((node) => !String(node.name?.value ?? "").trim())
      .map((node) => String(node.role?.value ?? "unknown")),
  ).toEqual([]);
}

async function pressKey(client: CdpClient, key: string, code = key): Promise<void> {
  const windowsVirtualKeyCode =
    key === "Enter" ? 13 : key === "Tab" ? 9 : key === "Escape" ? 27 : undefined;
  const params = {
    key,
    code,
    ...(windowsVirtualKeyCode === undefined
      ? {}
      : { nativeVirtualKeyCode: windowsVirtualKeyCode, windowsVirtualKeyCode }),
  };
  await client.send("Input.dispatchKeyEvent", {
    type: "keyDown",
    ...params,
    ...(key === "Enter" ? { text: "\r" } : {}),
  });
  await client.send("Input.dispatchKeyEvent", { type: "keyUp", ...params });
}

async function focusButton(client: CdpClient, label: string): Promise<void> {
  expect(
    await evaluate(
      client,
      `(() => {
        const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.trim() === ${JSON.stringify(label)} && !item.disabled);
        button?.focus();
        return document.activeElement === button;
      })()`,
    ),
  ).toBe(true);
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
    const fixture = createSyntheticDemo("iron-condor-lifecycle-v1");
    await writeFile(
      fixturePath,
      JSON.stringify({
        ...fixture,
        provenance: {
          ...fixture.provenance,
          source: `synthetic-${"long-source-token-".repeat(20)}`,
        },
      }),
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
    await waitFor(
      client,
      "Boolean(document.querySelector('dialog[aria-labelledby=\"tour-title\"]')?.open)",
    );
    expect(await evaluate(client, "document.body.textContent.includes('Step 1 of 5')")).toBe(true);
    expect(await evaluate(client, "document.activeElement?.id")).toBe("tour-title");
    await focusButton(client, "Next");
    await pressKey(client, "Enter");
    await waitFor(client, "document.body.textContent.includes('Step 2 of 5')");
    await waitFor(client, "document.activeElement?.id === 'tour-title'");
    await focusButton(client, "Skip tour");
    await pressKey(client, "Enter");
    await waitFor(
      client,
      "!document.querySelector('dialog[aria-labelledby=\"tour-title\"]')?.open",
    );
    await focusButton(client, "Take a guided tour");
    await pressKey(client, "Enter");
    await waitFor(
      client,
      "Boolean(document.querySelector('dialog[aria-labelledby=\"tour-title\"]')?.open) && document.body.textContent.includes('Step 1 of 5')",
    );
    await focusButton(client, "Skip tour");
    await pressKey(client, "Enter");
    expect(await evaluate(client, "document.activeElement?.textContent?.trim()")).toBe(
      "Take a guided tour",
    );
    expect(
      await evaluate(
        client,
        `(() => {
          const setValue = (text, value) => {
            const label = [...document.querySelectorAll('label')].find((node) => node.textContent?.includes(text));
            const input = label?.control;
            if (!input) return false;
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
            input.dispatchEvent(new Event('input', { bubbles: true }));
            return true;
          };
          return setValue('Expiry date', '2026-02-03') && setValue('Profit target', '75') && setValue('Stop loss', '150');
        })()`,
      ),
    ).toBe(true);
    await focusButton(client, "Prepare the sample case");
    await pressKey(client, "Enter");
    await waitFor(client, "document.body.textContent.includes('Guided weekly example prepared')");
    await waitFor(client, "document.activeElement?.id === 'condor-expiry'");
    expect(
      await evaluate(
        client,
        `(() => Object.fromEntries([...document.querySelectorAll('label')]
          .filter((label) => ['Expiry date', 'Profit target (%)', 'Stop loss (%)'].some((text) => label.textContent?.includes(text)))
          .map((label) => [label.textContent?.trim(), label.control?.value])))()`,
      ),
    ).toEqual({
      "Expiry date": "2026-01-20",
      "Profit target (%)": "",
      "Stop loss (%)": "",
    });
    await assertAccessibleControls(client);

    expect(
      await evaluate(
        client,
        `(() => {
          const controls = [...document.querySelectorAll('button, input, select, a[href]')]
            .filter((node) => !node.disabled && node.getAttribute('aria-hidden') !== 'true');
          return controls.filter((node) => {
            const labelledBy = node.getAttribute('aria-labelledby');
            const externalLabel = labelledBy
              ? labelledBy.split(/\\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
              : '';
            const wrappedLabel = node.closest('label')?.textContent ?? '';
            const explicitLabel = node.id
              ? document.querySelector('label[for="' + CSS.escape(node.id) + '"]')?.textContent ?? ''
              : '';
            const name = node.getAttribute('aria-label') || externalLabel || wrappedLabel || explicitLabel || node.textContent || node.getAttribute('title');
            return !name?.trim();
          }).map((node) => node.outerHTML.slice(0, 160));
        })()`,
      ),
    ).toEqual([]);
    expect(
      await evaluate(
        client,
        `(() => {
          const levels = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')]
            .map((heading) => Number(heading.tagName.slice(1)));
          return Boolean(document.querySelector('main')) && levels[0] === 1 && levels.every((level, index) => index === 0 || level <= levels[index - 1] + 1);
        })()`,
      ),
    ).toBe(true);
    await client.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await client.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    expect(
      await evaluate(client, "getComputedStyle(document.documentElement).scrollBehavior"),
    ).toBe("auto");
    expect(
      await evaluate(
        client,
        "Math.max(...getComputedStyle(document.querySelector('.tour-trigger')).transitionDuration.split(',').map((value) => Number.parseFloat(value)))",
      ),
    ).toBeLessThanOrEqual(0.01);
    expect(await horizontalOverflow(client)).toEqual([]);
    await focusButton(client, "Take a guided tour");
    await pressKey(client, "Enter");
    await waitFor(client, "document.querySelector('dialog')?.open === true");
    expect(await horizontalOverflow(client)).toEqual([]);
    await pressKey(client, "Escape");
    await waitFor(client, "document.querySelector('dialog')?.open === false");
    expect(await evaluate(client, "document.activeElement?.textContent?.trim()")).toBe(
      "Take a guided tour",
    );
    await client.send("Emulation.setDeviceMetricsOverride", {
      width: 375,
      height: 667,
      deviceScaleFactor: 1,
      mobile: true,
    });
    expect(await horizontalOverflow(client)).toEqual([]);
    const documentNode = (await client.send("DOM.getDocument")) as {
      readonly root: { readonly nodeId: number };
    };
    const fileInput = (await client.send("DOM.querySelector", {
      nodeId: documentNode.root.nodeId,
      selector: 'input[type="file"]',
    })) as { readonly nodeId: number };
    await client.send("DOM.setFileInputFiles", { files: [fixturePath], nodeId: fileInput.nodeId });
    await waitFor(client, "document.body.textContent.includes('Local canonical JSON')");
    expect(
      await evaluate(
        client,
        `(() => [...document.querySelectorAll('.quality-grid article')]
          .every((card) => card.scrollWidth <= card.clientWidth + 1))()`,
      ),
    ).toBe(true);

    const setLabelledInput = (label: string, value: string) => `(() => {
      const labelNode = [...document.querySelectorAll('label')].find((node) => node.textContent?.includes(${JSON.stringify(label)}));
      const input = labelNode?.control;
      if (!input) return false;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`;
    expect(await evaluate(client, setLabelledInput("Profit target", "50"))).toBe(true);
    expect(await evaluate(client, setLabelledInput("Stop loss", "100"))).toBe(true);
    expect(
      await evaluate(
        client,
        `(() => {
          const label = [...document.querySelectorAll('label')].find((node) => node.textContent?.includes('Profit target'));
          const input = label?.control;
          input?.focus();
          return document.activeElement === input;
        })()`,
      ),
    ).toBe(true);
    await pressKey(client, "Tab");
    expect(
      await evaluate(client, "document.activeElement?.labels?.[0]?.textContent?.trim()"),
    ).toContain("Stop loss");
    expect(
      await evaluate(
        client,
        `(() => {
          const style = getComputedStyle(document.activeElement);
          return style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) > 0;
        })()`,
      ),
    ).toBe(true);
    await waitFor(
      client,
      "[...document.querySelectorAll('button')].some((button) => button.textContent.includes('Run replay') && !button.disabled)",
    );
    await focusButton(client, "Run replay");
    await pressKey(client, "Enter");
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
    await assertAccessibleControls(client);
    expect(await horizontalOverflow(client)).toEqual([]);

    await focusButton(client, "Save locally");
    await pressKey(client, "Enter");
    await waitFor(client, "document.body.textContent.includes('Run saved locally')");
    await focusButton(client, "Reopen");
    await pressKey(client, "Enter");
    await waitFor(client, "document.body.textContent.includes('reopened local receipt')");
    await assertAccessibleControls(client);
    expect(await horizontalOverflow(client)).toEqual([]);
    const reopenedRunId = await evaluate(
      client,
      "document.querySelector('#history-receipt-title')?.textContent",
    );
    await focusButton(client, "Export");
    await pressKey(client, "Enter");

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
