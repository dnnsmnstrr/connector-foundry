import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron, expect } from "@playwright/test";

// "Send to SolidCraft" (desktop/solidcraft.cjs) from the click to the
// socket, against a stand-in for SolidCraft's control channel: the app is
// pointed at a control folder of the test's own (SOLIDCRAFT_CONTROL_DIR,
// which SolidCraft itself honours), so a SolidCraft that happens to run on
// this computer is never touched.

const executable = process.env.DESKTOP_EXECUTABLE ? path.resolve(process.env.DESKTOP_EXECUTABLE) : null;
const TOKEN = "0123456789abcdef".repeat(4);
// Kept as a CI artifact beside app.test.mjs's, for the same reason.
const screenshots = fileURLToPath(
  new URL(`../../test-results/desktop/${process.platform}-${process.arch}/`, import.meta.url),
);

test(
  "Send to SolidCraft has the running SolidCraft insert the rendered 3MF",
  { timeout: 180_000 },
  async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "foundry-solidcraft-"));
    const profile = path.join(directory, "profile");
    const control = path.join(directory, "control");
    await mkdir(profile, { recursive: true });
    await mkdir(control, { recursive: true });
    // No automatic update checks: a test must never reach GitHub.
    await writeFile(path.join(profile, "updates.json"), JSON.stringify({ autoCheck: false }));

    const requests = [];
    const server = net.createServer((socket) => {
      socket.setEncoding("utf8");
      let received = "";
      socket.on("data", async (chunk) => {
        received += chunk;
        const end = received.indexOf("\n");
        if (end < 0) return;
        const request = JSON.parse(received.slice(0, end));
        // Read while the request is open, as SolidCraft would.
        const file = await readFile(request.params.params.path).catch(() => null);
        requests.push({ request, file });
        socket.write(`${JSON.stringify({ id: request.id, ok: true, result: { component_name: "part" } })}\n`);
      });
      socket.on("error", () => {});
    });
    await once(server.listen(0, "127.0.0.1"), "listening");
    const { port } = /** @type {net.AddressInfo} */ (server.address());
    await writeFile(path.join(control, "current.port"), `${port}\n`);
    await writeFile(path.join(control, `${port}.token`), `${TOKEN}\n`);

    let app;
    try {
      app = await electron.launch({
        ...(executable ? { executablePath: executable } : {}),
        args: [...(executable ? [] : ["."]), `--user-data-dir=${profile}`],
        env: { ...process.env, SOLIDCRAFT_CONTROL_DIR: control },
      });
      const page = await app.firstWindow();
      // The first render includes WASM engine startup.
      const send = page.getByRole("button", { name: "Send to SolidCraft" });
      await expect(send).toBeEnabled({ timeout: 90_000 });
      await send.click();
      await expect(page.getByRole("button", { name: "Sent to SolidCraft" })).toBeVisible({ timeout: 30_000 });
      await mkdir(screenshots, { recursive: true });
      await page.screenshot({ path: path.join(screenshots, "solidcraft.png") });

      assert.equal(requests.length, 1);
      const [{ request, file }] = requests;
      assert.equal(request.token, TOKEN);
      assert.equal(request.method, "engine.execute");
      assert.equal(request.params.command, "file.insert_mesh");
      assert.match(path.basename(request.params.params.path), /\.3mf$/);
      // A 3MF is a zip.
      assert.equal(file?.subarray(0, 2).toString("latin1"), "PK");

      // With SolidCraft gone the button says so instead of failing silently.
      await once(server.close(), "close");
      await expect(send).toBeVisible();
      await send.click();
      await expect(page.getByText(/Couldn't reach SolidCraft/)).toBeVisible({ timeout: 30_000 });
      assert.equal(requests.length, 1);
    } finally {
      await app?.close();
      if (server.listening) server.close();
      await rm(directory, { recursive: true, force: true, maxRetries: 5 });
    }
  },
);
