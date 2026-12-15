#!/usr/bin/env node
import addAPITools from "@buildwithlayer/openapi-to-tools/mcp.js";
import type { APITool } from "@buildwithlayer/openapi-to-tools/types.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import axios from "axios";
import { config } from "./config.js";
import { tools } from "./tools.js";

const CAL_API_BASE_URL = "https://api.cal.com/";

// Accept the key with or without a "Bearer " prefix.
const apiKey = process.env.CAL_API_KEY?.trim().replace(/^Bearer\s+/i, "");

const isAuthorizationHeader = (param: NonNullable<APITool["params"]>[number]) =>
  "in" in param &&
  param.in === "header" &&
  param.name.toLowerCase() === "authorization";

// The server adds the Authorization header itself, so it is removed from the
// tool inputs. Otherwise the model is asked for it and, when it is filled in
// as a default value, sees the API key in the tool schema.
const withoutAuthorizationParam = (tool: APITool): APITool => {
  const params = tool.params?.filter((param) => !isAuthorizationHeader(param));
  return { ...tool, params: params?.length ? params : undefined };
};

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

// Filters all clerk MCP tools to selected few most likely for MCP use
let workingTools: APITool[] = tools.map((tool: APITool) => ({
  ...withoutAuthorizationParam(tool),
  name: tool.name.split("_").slice(-1)[0],
}));
if (!(process.argv.includes("--all-tools") || process.argv.includes("-a"))) {
  workingTools = workingTools.filter((tool) =>
    config.defaultTools.includes(tool.name),
  );
}

// The third argument of addAPITools only sets default values in tool schemas;
// it does not add request headers. Send the key on every Cal.com API request
// instead, through the axios instance that openapi-to-tools uses.
if (apiKey) {
  axios.interceptors.request.use((request) => {
    if (request.url?.startsWith(CAL_API_BASE_URL)) {
      request.headers.set("Authorization", `Bearer ${apiKey}`);
    }
    return request;
  });
} else {
  console.error(
    "CAL_API_KEY is not set, so requests that need authentication will fail.",
  );
}

addAPITools(server, workingTools as APITool[]);

const transport = new StdioServerTransport();
await server.connect(transport);
