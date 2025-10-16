import addAPITools from "@buildwithlayer/openapi-to-tools/mcp.js";
import type { APITool } from "@buildwithlayer/openapi-to-tools/types.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import { json } from "express";
import axios from "axios";
import { randomUUID } from "node:crypto";
import { config } from "./config.js";
import { tools } from "./tools.js";

const app = express();
app.use(json({ limit: "4mb" }));

function buildServer(apiKey: string): McpServer {
  const server = new McpServer(
    {
      name: "cal-com",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
      },
    },
  );

  let workingTools: APITool[] = tools.map((tool: APITool) => ({
    ...tool,
    name: tool.name.split("_").slice(-1)[0],
  }));
  if (!(process.argv.includes("--all-tools") || process.argv.includes("-a"))) {
    workingTools = workingTools.filter((tool) =>
      config.defaultTools.includes(tool.name),
    );
  }

  const bearer = apiKey.startsWith("Bearer ") ? apiKey : `Bearer ${apiKey}`;
  addAPITools(server, workingTools as APITool[], {
    Authorization: bearer,
  });
  return server;
}

const mcpPath = process.env.MCP_PATH ?? "/mcp";

// Attach Authorization from MCP client to outgoing API calls
let currentAuthHeader: string | undefined;
type SessionBundle = { server: McpServer; transport: StreamableHTTPServerTransport };
const sessions = new Map<string, SessionBundle>();
axios.interceptors.request.use((config) => {
  if (!config.headers) config.headers = {} as any;
  if (!("authorization" in config.headers) && currentAuthHeader) {
    (config.headers as any)["authorization"] = currentAuthHeader;
  }
  return config;
});

app.all(mcpPath, async (req, res) => {
  // Capture auth from client request (prefer Authorization, fallback to x-cal-api-key/x-api-key)
  const authHeader = (req.headers["authorization"] as string | undefined)
    || (req.headers["x-cal-api-key"] as string | undefined)
    || (req.headers["x-api-key"] as string | undefined);
  if (authHeader && authHeader.length > 0) {
    currentAuthHeader = authHeader.startsWith("Bearer ") ? authHeader : `Bearer ${authHeader}`;
  }

  // Route by session when provided
  const sidHeader = req.headers["mcp-session-id"];
  const sid = typeof sidHeader === "string" ? sidHeader : undefined;
  if (sid && sessions.has(sid)) {
    const bundle = sessions.get(sid)!;
    await bundle.transport.handleRequest(req as any, res as any, (req as any).body);
    return;
  }

  // No session: initialize a new one; require some form of API key
  if (!authHeader) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const server = buildServer(currentAuthHeader!);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => randomUUID(),
    onsessioninitialized: (newSid: string) => {
      sessions.set(newSid, { server, transport });
      transport.onclose = () => {
        sessions.delete(newSid);
      };
    },
  });
  await server.connect(transport);
  await transport.handleRequest(req as any, res as any, (req as any).body);
});

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => {
  const host = process.env.HOST ?? "localhost";
  // eslint-disable-next-line no-console
  console.log(`MCP Streamable HTTP server listening at http://${host}:${port}${mcpPath}`);
});


