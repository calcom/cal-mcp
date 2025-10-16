# Cal.com MCP Server

> ⚠️ **Warning**: This project is in active development and subject to rapid changes. Features and APIs may be modified frequently. If you have feedback or workflows you'd like to see supported, please get in touch.

Model Context Protocol (MCP) is a [standardized protocol](https://modelcontextprotocol.io/introduction) for managing context between large language models (LLMs) and external systems or services like Cal.com.

Cal.com's MCP server allows you to use any MCP Client (Claude Desktop, Cursor, Windsurf and many others) to use natural language and your LLM to accomplish things with Cal.com.

## Setup

### Requirements

- Node.js >= v18.0.0
- MCP Client
- Cal.com API Key - get this from your Cal.com account settings

> ⚠️ **Security Warning**: Never share or commit your Cal.com API Key. If exposed, immediately rotate it in your Cal.com account.

### Installation

Installation will vary depending on your client, but in most cases you'll need to add the JSON below to your MCP config file. Be sure to insert your Cal.com API token.

```json
{
  "mcpServers": {
    "cal": {
      "command": "npx",
      "args": [
        "@calcom/cal-mcp@latest"
      ],
      "env": {
        "CAL_API_KEY": "YOUR CAL API KEY"
      }
    }
  }
}
```

### Streamable HTTP transport (optional)

This server also exposes an HTTP transport using the MCP Streamable HTTP spec. Keep the stdio CLI entry as-is; use HTTP when you want to connect over a URL.

- Endpoint: `GET/POST /mcp` (default path; configurable with `MCP_PATH`)
- Port: `PORT` env (default `3000`)
- Auth header (required): send either
  - `Authorization: Bearer <CAL_API_KEY>`
  - or `x-cal-api-key: <CAL_API_KEY>` (or `x-api-key`)

Run locally (no build step):

```bash
PORT=3000 MCP_PATH=/mcp npm run dev
```

Connect with MCP Inspector:

1. Open the Inspector.
2. Transport: Streamable HTTP
3. Server URL: `http://localhost:3000/mcp`
4. Headers:
   - `Authorization: Bearer <CAL_API_KEY>`
   - Inspector handles required `Accept` headers automatically.

Notes:
- The server manages sessions per `mcp-session-id`. Your client should reuse this header automatically after initialization.
- If you see “Server not initialized,” ensure your client reuses the same `mcp-session-id` for follow-up requests.

## Features

This project supports tools for **all** Cal.com API endpoints by setting the `--all-tools` flags`. It also supports some prompt **workflows** tested in Cursor which allow you to quickstart Cal.com applications.

### Supported Tools

By default, the following core Cal.com API tools are enabled:

- `getBooking`
- `getBookings`
- `createBooking`
- `rescheduleBooking`
- `cancelBooking`
- `getEventTypes`
- `getEventTypeById`
- `updateEventType`
- `deleteEventType`

To access additional tools:

1. Add the `--all-tools` or `-a` to args in your MCP configuration
2. Run the MCP server
3. Use your MCP client's tool discovery feature
