# apple-mcp Development Guidelines

This document provides guidelines for AI agents working on the apple-mcp codebase.

## Project Overview

Apple MCP (Model Context Protocol) server providing tools for interacting with Apple
applications (Contacts, Notes, Messages, Mail, Reminders, Calendar, Maps) via AppleScript.

## Commands

### Development
```bash
bun run dev              # Start development server (runs index.ts)
bun run build            # Build for production (outputs to dist/index.js)
bun run start            # Run production build
```

### Testing

Run all tests:
```bash
bun run test             # Run all tests via test-runner
bun test tests/**/*.test.ts --preload ./tests/setup.ts
```

Run a single test file:
```bash
bun test tests/integration/<name>.test.ts --preload ./tests/setup.ts
```

Run specific test suites:
```bash
bun run test:contacts    # Contacts tests (simple version)
bun run test:messages    # Messages tests
bun run test:notes       # Notes tests
bun run test:mail        # Mail tests
bun run test:reminders   # Reminders tests
bun run test:calendar    # Calendar tests
bun run test:maps        # Maps tests
```

Alternative using test-runner directly:
```bash
bun run test-runner.ts contacts
bun run test-runner.ts notes
bun run test-runner.ts all
```

### Test Timeouts
Tests interact with macOS apps via AppleScript and may need extended timeouts:
- Standard operations: 5-10 seconds
- Contact operations: 10-15 seconds
- Full test suites: May take several minutes

## Project Structure

```
apple-mcp/
├── index.ts           # Main MCP server entry point with request handlers
├── tools.ts           # MCP tool definitions (schemas and descriptions)
├── utils/             # Utility modules for each Apple app
│   ├── contacts.ts    # Contacts.app integration
│   ├── notes.ts       # Notes.app integration
│   ├── message.ts     # Messages.app integration
│   ├── mail.ts        # Mail.app integration
│   ├── reminders.ts   # Reminders.app integration
│   ├── calendar.ts    # Calendar.app integration
│   └── maps.ts        # Maps.app integration
├── tests/
│   ├── setup.ts       # Test setup/teardown hooks
│   ├── fixtures/      # Test data fixtures
│   ├── helpers/       # Test utility functions
│   └── integration/   # Integration tests for each module
└── test-runner.ts     # Custom test runner script
```

## Code Style

### TypeScript Configuration
- Target: ESNext
- Module: ESNext with bundler resolution
- Strict mode enabled
- Uses Bun runtime

### Formatting
- 2-space indentation (tabs in some files)
- Keep lines under 100 characters
- Use explicit type annotations for function parameters and returns
- No trailing semicolons required (mixed usage in codebase)

### Naming Conventions
- **Types/Interfaces**: PascalCase (`Note`, `CreateNoteResult`, `ModuleMap`)
- **Tool Constants**: SCREAMING_SNAKE_CASE (`CONTACTS_TOOL`, `NOTES_TOOL`)
- **Variables/Functions**: camelCase (`findNumber`, `getAllNotes`, `searchText`)
- **Files**: kebab-case for test files, camelCase for utils

### Imports
- Use ESM import syntax
- Include `.js` extensions for local imports in production code
- External packages first, then internal modules
- Example:
```typescript
import { runAppleScript } from "run-applescript";
import { type Tool } from "@modelcontextprotocol/sdk/types.js";
import tools from "./tools";
```

### Exports
- Use default exports for utility modules
- Export object with all public functions:
```typescript
export default { getAllNumbers, findNumber, findContactByPhone };
```

## Error Handling

### AppleScript Operations
- Always wrap AppleScript execution in try/catch
- Check for access permissions before operations
- Return structured results with success status and messages:
```typescript
return {
  success: false,
  message: `Failed to create note: ${error.message}`
};
```

### Type Guards
- Use type guard functions for validating MCP tool arguments
- Check all required parameters before operations
- Pattern: `isContactsArgs()`, `isNotesArgs()`, etc.

### Permission Handling
- Check app access before operations using `requestXxxAccess()` functions
- Provide clear instructions when permissions are missing
- Example pattern in `utils/contacts.ts:29-51`

## MCP Tool Development

### Tool Definition Pattern (tools.ts)
```typescript
const EXAMPLE_TOOL: Tool = {
  name: "example",
  description: "Clear description of what the tool does",
  inputSchema: {
    type: "object",
    properties: {
      operation: {
        type: "string",
        description: "Operation to perform",
        enum: ["list", "search", "create"]
      },
      // ... other properties
    },
    required: ["operation"]
  }
};
```

### Handler Pattern (index.ts)
```typescript
case "toolname": {
  if (!isToolnameArgs(args)) {
    throw new Error("Invalid arguments for toolname tool");
  }
  try {
    const module = await loadModule("modulename");
    // Handle operations...
    return {
      content: [{ type: "text", text: result }],
      isError: false,
    };
  } catch (error) {
    return {
      content: [{ type: "text", text: `Error: ${error.message}` }],
      isError: true,
    };
  }
}
```

## AppleScript Integration

### Running AppleScript
```typescript
import { runAppleScript } from "run-applescript";

const script = `
tell application "Contacts"
    return name of people
end tell`;

const result = await runAppleScript(script);
```

### AppleScript Best Practices
- Escape special characters in user input (especially quotes)
- Use `quoted form of` for shell commands within AppleScript
- Set reasonable limits to avoid performance issues (`MAX_CONTACTS: 1000`)
- Handle both single results and arrays from AppleScript

## Testing Guidelines

### Test Structure
```typescript
import { describe, it, expect } from "bun:test";
import moduleUnderTest from "../../utils/module.js";

describe("Module Integration Tests", () => {
  describe("functionName", () => {
    it("should do expected behavior", async () => {
      const result = await moduleUnderTest.functionName();
      expect(result).toBeDefined();
    }, 10000); // Timeout in ms
  });
});
```

### Test Data
- Use fixtures from `tests/fixtures/test-data.ts`
- Test data is set up/torn down via `tests/setup.ts`
- Use helper functions from `tests/helpers/test-utils.ts`

### Assertions
- Check return types match expected structure
- Handle cases where test data may not exist
- Use console.log for debugging test state

## Dependencies

### Runtime
- `@modelcontextprotocol/sdk` - MCP server SDK
- `run-applescript` - AppleScript execution
- `zod` - Schema validation
- `@jxa/run` - JavaScript for Automation

### Development
- `bun` - Runtime and test framework
- `typescript` - Type checking

## Common Patterns

### Module Loading (Safe Mode)
The server supports lazy loading for reliability:
```typescript
async function loadModule<T extends "contacts" | "notes" | ...>(
  moduleName: T
): Promise<ModuleMap[T]> {
  // Dynamic import with caching
}
```

### Configuration Constants
```typescript
const CONFIG = {
  MAX_CONTACTS: 1000,
  TIMEOUT_MS: 10000,
  MAX_CONTENT_PREVIEW: 200,
};
```

### Result Types
```typescript
type CreateNoteResult = {
  success: boolean;
  note?: Note;
  message?: string;
  folderName?: string;
  usedDefaultFolder?: boolean;
};
```
