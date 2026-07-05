import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

export type ToolHandler = (args: Record<string, unknown>) => Promise<CallToolResult>;