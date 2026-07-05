import { type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { NotesSchema } from "../schemas.js";
import type { ToolHandler } from "./types.js";

async function loadNotes() {
  return (await import("../utils/notes.js")).default;
}

function textResponse(text: string, isError = false): CallToolResult {
  return {
    content: [{ type: "text", text }],
    isError,
  };
}

function formatNote(note: { name: string; content: string }): string {
  return `${note.name}:\n${note.content}`;
}

export const handleNotes: ToolHandler = async (args) => {
  const parsed = NotesSchema.parse(args);
  const notesModule = await loadNotes();

  switch (parsed.operation) {
    case "search": {
      if (!parsed.searchText) {
        return textResponse("Search text is required for search operation", true);
      }
      const searchResult = await notesModule.findNote(parsed.searchText);
      if (!searchResult.success) {
        return textResponse(searchResult.message || "Error searching notes", true);
      }
      const foundNotes = searchResult.data || [];
      return textResponse(
        foundNotes.length
          ? foundNotes.map(formatNote).join("\n\n")
          : `No notes found for "${parsed.searchText}"`,
      );
    }

    case "list": {
      const listResult = await notesModule.getAllNotes();
      if (!listResult.success) {
        return textResponse(listResult.message || "Error listing notes", true);
      }
      const allNotes = listResult.data || [];
      return textResponse(
        allNotes.length
          ? allNotes.map(formatNote).join("\n\n")
          : "No notes exist.",
      );
    }

    case "create": {
      if (!parsed.title || !parsed.body) {
        return textResponse("Title and body are required for create operation", true);
      }
      const result = await notesModule.createNote(parsed.title, parsed.body, parsed.folderName);
      return textResponse(
        result.success
          ? `Created note "${parsed.title}" in folder "${result.folderName}"${result.usedDefaultFolder ? " (created new folder)" : ""}.`
          : `Failed to create note: ${result.message}`,
        !result.success,
      );
    }

    default:
      return textResponse(`Unknown operation: ${parsed.operation}`, true);
  }
};