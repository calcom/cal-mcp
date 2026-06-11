/* global clearTimeout, console, process, setTimeout */

import { spawn } from "node:child_process";

const LOCAL_DEFINITION_REF_PREFIX = "#/$defs/";

const collectRefs = (value, refs = []) => {
  if (!value || typeof value !== "object") {
    return refs;
  }

  if (typeof value.$ref === "string") {
    refs.push(value.$ref);
  }

  for (const nestedValue of Object.values(value)) {
    collectRefs(nestedValue, refs);
  }

  return refs;
};

const send = (child, message) => {
  child.stdin.write(`${JSON.stringify(message)}\n`);
};

const listTools = async () =>
  new Promise((resolve, reject) => {
    const child = spawn("node", ["dist/index.js"], {
      env: {
        ...process.env,
        CAL_API_KEY: process.env.CAL_API_KEY ?? "cal_test_key",
      },
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let settled = false;
    const settle = (callback, value) => {
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(timeout);
      child.kill("SIGTERM");
      callback(value);
    };
    const timeout = setTimeout(() => {
      settle(reject, new Error("Timed out waiting for MCP tools/list response"));
    }, 5000);

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();

      const lines = stdout.split(/\r?\n/);
      const completeLines = stdout.endsWith("\n") ? lines : lines.slice(0, -1);
      const messages = completeLines.filter(Boolean).map((line) =>
        JSON.parse(line),
      );
      const response = messages.find((message) => message.id === 2);

      if (response) {
        settle(resolve, response.result?.tools ?? []);
      }
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("error", (error) => {
      settle(reject, error);
    });

    child.on("exit", (code) => {
      if (!settled && code !== null && code !== 0 && code !== 143) {
        settle(
          reject,
          new Error(`MCP server exited with code ${code}: ${stderr}`),
        );
      }
    });

    send(child, {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: {
          name: "schema-check",
          version: "0.0.0",
        },
      },
    });
    send(child, {
      jsonrpc: "2.0",
      method: "notifications/initialized",
      params: {},
    });
    send(child, {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list",
      params: {},
    });
  });

const tools = await listTools();
const problems = [];

for (const tool of tools) {
  const refs = collectRefs(tool.inputSchema);
  const localRefs = refs.filter((ref) =>
    ref.startsWith(LOCAL_DEFINITION_REF_PREFIX),
  );

  if (localRefs.length > 0) {
    problems.push(`${tool.name}: ${[...new Set(localRefs)].join(", ")}`);
  }
}

if (problems.length > 0) {
  console.error("Tool schemas contain local $defs references:");
  for (const problem of problems) {
    console.error(`- ${problem}`);
  }
  process.exit(1);
}

console.log(`Checked ${tools.length} tool schemas; no local $defs refs found.`);
