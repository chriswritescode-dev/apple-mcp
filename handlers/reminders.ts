import { type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { RemindersSchema } from "../schemas.js";
import type { ToolHandler } from "./types.js";

async function loadReminders() {
  return (await import("../utils/reminders.js")).default;
}

function textResponse(text: string, isError = false): CallToolResult {
  return {
    content: [{ type: "text", text }],
    isError,
  };
}

export const handleReminders: ToolHandler = async (args) => {
  const parsed = RemindersSchema.parse(args);
  const remindersModule = await loadReminders();

  switch (parsed.operation) {
    case "list": {
      const listsResult = await remindersModule.getAllLists();
      const allRemindersResult = await remindersModule.getAllReminders();
      if (!listsResult.success || !allRemindersResult.success) {
        return textResponse(
          listsResult.message || allRemindersResult.message || "Error listing reminders",
          true,
        );
      }
      const lists = listsResult.data || [];
      const allReminders = allRemindersResult.data || [];
      return textResponse(`Found ${lists.length} lists and ${allReminders.length} reminders.`);
    }

    case "search": {
      if (!parsed.searchText) {
        return textResponse("Search text is required for search operation", true);
      }
      const searchResult = await remindersModule.searchReminders(parsed.searchText);
      if (!searchResult.success) {
        return textResponse(searchResult.message || "Error searching reminders", true);
      }
      const results = searchResult.data || [];
      return textResponse(
        results.length > 0
          ? `Found ${results.length} reminders matching "${parsed.searchText}".`
          : `No reminders found matching "${parsed.searchText}".`,
      );
    }

    case "open": {
      if (!parsed.searchText) {
        return textResponse("Search text is required for open operation", true);
      }
      const result = await remindersModule.openReminder(parsed.searchText);
      if (!result.success) {
        return textResponse(result.message || "Error opening reminder", true);
      }
      const reminder = result.data;
      return textResponse(
        `Opened Reminders app. Found reminder: ${reminder?.name}`,
      );
    }

    case "create": {
      if (!parsed.name) {
        return textResponse("Name is required for create operation", true);
      }
      const createResult = await remindersModule.createReminder(
        parsed.name,
        parsed.listName,
        parsed.notes,
        parsed.dueDate,
      );
      if (!createResult.success) {
        return textResponse(createResult.message || "Error creating reminder", true);
      }
      const createdReminder = createResult.data!;
      return textResponse(
        `Created reminder "${createdReminder.name}" ${parsed.listName ? `in list "${parsed.listName}"` : ""}.`,
      );
    }

    case "listById": {
      if (!parsed.listId) {
        return textResponse("List ID is required for listById operation", true);
      }
      const listByIdResult = await remindersModule.getRemindersFromListById(
        parsed.listId,
        parsed.props,
      );
      if (!listByIdResult.success) {
        return textResponse(listByIdResult.message || "Error getting reminders from list", true);
      }
      const results = listByIdResult.data || [];
      return textResponse(
        results.length > 0
          ? `Found ${results.length} reminders in list with ID "${parsed.listId}".`
          : `No reminders found in list with ID "${parsed.listId}".`,
      );
    }

    default:
      return textResponse("Unknown operation", true);
  }
};