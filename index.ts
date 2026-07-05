#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
	CallToolRequestSchema,
	ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import tools from "./tools";
import handlers from "./handlers/index.js";

console.error("Starting apple-mcp server...");

const server = new Server(
	{
		name: "Apple MCP tools",
		version: "1.0.0",
	},
	{
		capabilities: {
			tools: {},
		},
	},
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
	tools,
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
	try {
		const { name, arguments: args } = request.params;

		if (!args) {
			throw new Error("No arguments provided");
		}

		const handler = handlers[name];
		if (!handler) {
			return {
				content: [{ type: "text", text: `Unknown tool: ${name}` }],
				isError: true,
			};
		}

		return await handler(args as Record<string, unknown>);
	} catch (error) {
		return {
			content: [
				{
					type: "text",
					text: `Error: ${error instanceof Error ? error.message : String(error)}`,
				},
			],
			isError: true,
		};
	}
});

// Start the server transport
console.error("Setting up MCP server transport...");

(async () => {
	try {
		console.error("Initializing transport...");
		const transport = new StdioServerTransport();

		// Ensure stdout is only used for JSON messages
		console.error("Setting up stdout filter...");
		const originalStdoutWrite = process.stdout.write.bind(process.stdout);
		process.stdout.write = (chunk: any, encoding?: any, callback?: any) => {
			// Only allow JSON messages to pass through
			if (typeof chunk === "string" && !chunk.startsWith("{")) {
				console.error("Filtering non-JSON stdout message");
				return true; // Silently skip non-JSON messages
			}
			return originalStdoutWrite(chunk, encoding, callback);
		};

		console.error("Connecting transport to server...");
		await server.connect(transport);
		console.error("Server connected successfully!");
	} catch (error) {
		console.error("Failed to initialize MCP server:", error);
		process.exit(1);
	}
})();