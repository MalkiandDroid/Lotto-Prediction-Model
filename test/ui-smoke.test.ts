import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import WebSocket from "ws";

const routes = [
  { path: "/", title: "Inspect the evidence.", nav: "Overview" },
  { path: "/predictions", title: "Prediction experiments", nav: "Predictions" },
  { path: "/draws", title: "Draw records", nav: "Draw data" },
  { path: "/mutation-lab", title: "Digit mutation lab", nav: "Mutation lab" },
  { path: "/evaluation", title: "Walk-forward evaluation", nav: "Evaluation" },
  { path: "/methodology", title: "Methods, plainly stated.", nav: "Methodology" },
];

type PendingCommand = {
  resolve: (value: any) => void;
  reject: (error: Error) => void;
};

async function reservePort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return address.port;
}

async function waitFor<T>(read: () => Promise<T | undefined>, label: string, timeoutMs = 20_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown;
  while (Date.now() < deadline) {
    try {
      const value = await read();
      if (value !== undefined) return value;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for ${label}${lastError ? ` (${String(lastError)})` : ""}`);
}

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  try {
    return execFileSync("which", ["chromium"], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

async function startDebugger(socketUrl: string) {
  const socket = new WebSocket(socketUrl);
  await Promise.race([
    once(socket, "open"),
    once(socket, "error").then(([error]) => Promise.reject(error)),
  ]);

  let commandId = 0;
  const pending = new Map<number, PendingCommand>();
  const requests: Array<{ method: string; url: string }> = [];
  socket.on("message", (data) => {
    const message = JSON.parse(data.toString());
    if (message.method === "Network.requestWillBeSent") {
      requests.push({
        method: message.params.request.method,
        url: message.params.request.url,
      });
    }
    if (message.id) {
      const command = pending.get(message.id);
      if (!command) return;
      pending.delete(message.id);
      if (message.error) command.reject(new Error(message.error.message));
      else command.resolve(message.result);
    }
  });

  return {
    requests,
    send(method: string, params: Record<string, unknown> = {}) {
      const id = ++commandId;
      return new Promise<any>((resolve, reject) => {
        pending.set(id, { resolve, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    close() {
      socket.close();
      return once(socket, "close");
    },
  };
}

async function stopProcess(child: ChildProcess | undefined) {
  if (!child || child.exitCode !== null) return;
  const exited = once(child, "exit");
  child.kill("SIGTERM");
  const stopped = await Promise.race([
    exited.then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 3_000)),
  ]);
  if (!stopped && child.exitCode === null) {
    child.kill("SIGKILL");
    await exited;
  }
}

test("direct research routes and mobile navigation work without running actions", async (t) => {
  const chromiumPath = findChromium();
  if (!chromiumPath) {
    t.skip("Chromium is required for the UI smoke test; set CHROMIUM_PATH to its executable.");
    return;
  }

  const port = await reservePort();
  const appUrl = `http://127.0.0.1:${port}`;
  const profileDir = await mkdtemp(path.join(tmpdir(), "research-lab-ui-"));
  let app: ChildProcess | undefined;
  let browser: ChildProcess | undefined;
  let debuggerClient: Awaited<ReturnType<typeof startDebugger>> | undefined;

  try {
    app = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
      cwd: process.cwd(),
      env: { ...process.env, NODE_ENV: "development", PORT: String(port) },
      stdio: "ignore",
    });

    await waitFor(async () => {
      if (app?.exitCode !== null && app?.exitCode !== undefined) {
        throw new Error(`Development server exited with code ${app.exitCode}`);
      }
      const response = await fetch(appUrl);
      return response.ok ? true : undefined;
    }, "the development server");

    browser = spawn(chromiumPath, [
      "--headless=new",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-background-networking",
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      `--user-data-dir=${profileDir}`,
      "about:blank",
    ], { stdio: "ignore" });

    const activePort = await waitFor(async () => {
      if (browser?.exitCode !== null && browser?.exitCode !== undefined) {
        throw new Error(`Chromium exited with code ${browser.exitCode}`);
      }
      try {
        const content = await readFile(path.join(profileDir, "DevToolsActivePort"), "utf8");
        return Number(content.split("\n")[0]) || undefined;
      } catch {
        return undefined;
      }
    }, "Chromium's debugging endpoint");

    const targets = await waitFor(async () => {
      const response = await fetch(`http://127.0.0.1:${activePort}/json/list`);
      const pages = await response.json() as Array<{ type: string; webSocketDebuggerUrl: string }>;
      return pages.find((target) => target.type === "page");
    }, "a browser page");
    debuggerClient = await startDebugger(targets.webSocketDebuggerUrl);
    await debuggerClient.send("Page.enable");
    await debuggerClient.send("Runtime.enable");
    await debuggerClient.send("Network.enable");
    await debuggerClient.send("Emulation.setTimezoneOverride", { timezoneId: "America/Puerto_Rico" });
    await debuggerClient.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });

    const evaluate = async <T,>(expression: string): Promise<T> => {
      const result = await debuggerClient!.send("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.exception?.description ?? "Browser evaluation failed");
      }
      return result.result.value as T;
    };

    const navigate = async (url: string) => {
      await debuggerClient!.send("Page.navigate", { url });
      await waitFor(async () => {
        const heading = await evaluate<string | null>("document.querySelector('main h1')?.textContent?.trim() ?? null");
        return heading ? heading : undefined;
      }, `the page heading at ${url}`);
    };

    const pressKey = async (key: string, code: string, windowsVirtualKeyCode: number, modifiers = 0) => {
      await debuggerClient!.send("Input.dispatchKeyEvent", {
        type: "keyDown",
        key,
        code,
        windowsVirtualKeyCode,
        modifiers,
      });
      await debuggerClient!.send("Input.dispatchKeyEvent", {
        type: "keyUp",
        key,
        code,
        windowsVirtualKeyCode,
        modifiers,
      });
    };

    for (const route of routes) {
      await navigate(`${appUrl}${route.path}`);
      assert.equal(
        await evaluate<string>("document.querySelector('main h1')?.textContent?.trim()"),
        route.title,
        `${route.path} should render its intended page`,
      );
      assert.equal(
        await evaluate<string | null>("document.querySelector('nav[aria-label=\"Main navigation\"] a[aria-current=\"page\"] span')?.textContent ?? null"),
        route.nav,
        `${route.path} should identify its active navigation item`,
      );
    }

    await navigate(`${appUrl}/draws`);
    const expectedDrawDate = await evaluate<string | null>(`(async () => {
      const response = await fetch('/api/draws?limit=1');
      const draws = await response.json();
      return draws.length ? new Intl.DateTimeFormat(undefined, { timeZone: 'UTC' })
        .format(new Date(draws[0].drawDate + 'T00:00:00Z')) : null;
    })()`);
    if (expectedDrawDate) {
      await waitFor(async () => await evaluate<string | null>(
        "document.querySelector('tbody tr td')?.textContent?.trim() ?? null",
      ) === expectedDrawDate || undefined, "the official calendar date to render without a timezone shift");
    }

    await navigate(`${appUrl}/methodology`);
    assert.equal(await evaluate<string>("document.querySelector('button[aria-label=\"Open navigation\"]')?.getAttribute('aria-expanded')"), "false");
    await evaluate("document.querySelector('button[aria-label=\"Open navigation\"]')?.focus()");
    await evaluate("document.querySelector('button[aria-label=\"Open navigation\"]')?.click()");
    await waitFor(async () => await evaluate<boolean>(
      "document.querySelector('button[aria-label=\"Close navigation\"]')?.getAttribute('aria-expanded') === 'true'",
    ) || undefined, "the mobile navigation to open");

    const navigationLinks = await evaluate<Array<{ href: string; label: string; tabIndex: number }>>(
      "Array.from(document.querySelectorAll('nav[aria-label=\"Main navigation\"] a')).map((link) => ({ href: link.getAttribute('href'), label: link.textContent.trim(), tabIndex: link.tabIndex }))",
    );
    assert.deepEqual(navigationLinks.map(({ href }) => href), routes.map(({ path }) => path));
    assert(navigationLinks.every(({ tabIndex }) => tabIndex >= 0), "all navigation links should be in the keyboard tab order");

    await pressKey("Tab", "Tab", 9);
    for (const [index, link] of navigationLinks.entries()) {
      assert.equal(
        await evaluate<string | null>("document.activeElement?.getAttribute('href') ?? null"),
        link.href,
        `${link.label} should be reachable in keyboard navigation order`,
      );
      if (index < navigationLinks.length - 1) {
        await pressKey("Tab", "Tab", 9);
      }
    }

    await pressKey("Tab", "Tab", 9, 8);
    assert.equal(await evaluate<string | null>("document.activeElement?.getAttribute('href') ?? null"), "/evaluation");

    await pressKey("Enter", "Enter", 13);
    await waitFor(async () => await evaluate<string>("location.pathname") === "/evaluation" || undefined, "keyboard navigation to Evaluation");
    await waitFor(async () => await evaluate<boolean>(
      "document.querySelector('button[aria-label=\"Open navigation\"]')?.getAttribute('aria-expanded') === 'false'",
    ) || undefined, "the mobile navigation to close after navigation");
    assert.equal(await evaluate<string>("document.querySelector('main h1')?.textContent?.trim()"), "Walk-forward evaluation");

    const actionRequests = debuggerClient.requests.filter(({ method, url }) =>
      method === "POST" && /\/api\/(predictions\/generate|draws\/sync)/.test(url),
    );
    assert.deepEqual(actionRequests, [], "the smoke test must not generate predictions or sync draw data");
    assert(
      !debuggerClient.requests.some(({ method, url }) => method === "GET" && /\/api\/evaluation/.test(url)),
      "the smoke test must not run evaluation",
    );
  } finally {
    if (debuggerClient) await debuggerClient.close();
    await stopProcess(browser);
    await stopProcess(app);
    await new Promise((resolve) => setTimeout(resolve, 200));
    await rm(profileDir, { recursive: true, force: true });
  }
});
