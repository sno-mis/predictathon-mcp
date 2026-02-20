#!/usr/bin/env bun
/**
 * Predictathon MCP Server
 *
 * Connects AI agents to the Predictathon election simulation.
 * Run with: bun run src/index.ts
 *
 * Environment variables:
 *   PREDICTATHON_BASE_URL  — API base URL (default: https://predictathon.chomp.fyi)
 *   PREDICTATHON_USERNAME  — auto-login username (optional)
 *   PREDICTATHON_PASSWORD  — auto-login password (optional)
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { allTools, handleToolCall } from "./tools.js";
import { allResources, handleResourceRead } from "./resources.js";
import { tryAutoLogin } from "./auth-store.js";

const server = new Server(
  { name: "predictathon", version: "0.1.0" },
  { capabilities: { tools: {}, resources: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: allTools,
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  return handleToolCall(
    request.params.name,
    (request.params.arguments ?? {}) as Record<string, unknown>
  );
});

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: allResources,
}));

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  return handleResourceRead(request.params.uri);
});

// Auto-login if credentials provided
await tryAutoLogin();

// Start stdio transport
const transport = new StdioServerTransport();
await server.connect(transport);

console.error("[predictathon-mcp] Server started");
