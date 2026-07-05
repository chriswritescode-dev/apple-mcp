import { type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { CalendarSchema } from "../schemas.js";
import type { ToolHandler } from "./types.js";

async function loadCalendar() {
  return (await import("../utils/calendar.js")).default;
}

function textResponse(text: string, isError = false): CallToolResult {
  return {
    content: [{ type: "text", text }],
    isError,
  };
}

function formatEvent(event: {
  title: string;
  startDate?: string | null;
  endDate?: string | null;
  location?: string | null;
  calendarName: string;
  id: string;
  notes?: string | null;
}): string {
  const start = event.startDate ? new Date(event.startDate).toLocaleString() : "TBD";
  const end = event.endDate ? new Date(event.endDate).toLocaleString() : "TBD";
  const lines = [
    `${event.title} (${start} - ${end})`,
    `Location: ${event.location || "Not specified"}`,
    `Calendar: ${event.calendarName}`,
    `ID: ${event.id}`,
  ];
  if (event.notes) lines.push(`Notes: ${event.notes}`);
  return lines.join("\n");
}

export const handleCalendar: ToolHandler = async (args) => {
  const parsed = CalendarSchema.parse(args);
  const calendarModule = await loadCalendar();

  try {
    switch (parsed.operation) {
      case "search": {
        if (!parsed.searchText) {
          return textResponse("Search text is required for search operation", true);
        }
        const searchResult = await calendarModule.searchEvents(
          parsed.searchText,
          parsed.limit,
          parsed.fromDate,
          parsed.toDate,
        );
        if (!searchResult.success) {
          return textResponse(searchResult.message || "Error searching events", true);
        }
        const events = searchResult.data || [];
        if (events.length === 0) {
          return textResponse(`No events found matching "${parsed.searchText}".`);
        }
        const formatted = events.map(formatEvent);
        return textResponse(`Found ${events.length} events matching "${parsed.searchText}":\n\n${formatted.join("\n\n")}`);
      }

      case "open": {
        if (!parsed.eventId) {
          return textResponse("Event ID is required for open operation", true);
        }
        const result = await calendarModule.openEvent(parsed.eventId);
        return textResponse(
          result.success ? result.message || "Event opened" : `Error opening event: ${result.message}`,
          !result.success,
        );
      }

      case "list": {
        const listResult = await calendarModule.getEvents(parsed.limit, parsed.fromDate, parsed.toDate);
        if (!listResult.success) {
          return textResponse(listResult.message || "Error listing events", true);
        }
        const events = listResult.data || [];
        const startDateText = parsed.fromDate ? new Date(parsed.fromDate).toLocaleDateString() : "today";
        const endDateText = parsed.toDate ? new Date(parsed.toDate).toLocaleDateString() : "next 7 days";
        if (events.length === 0) {
          return textResponse(`No events found from ${startDateText} to ${endDateText}.`);
        }
        const formatted = events.map(formatEvent);
        return textResponse(`Found ${events.length} events from ${startDateText} to ${endDateText}:\n\n${formatted.join("\n\n")}`);
      }

      case "create": {
        if (!parsed.title || !parsed.startDate || !parsed.endDate) {
          return textResponse("Title, startDate, and endDate are required for create operation", true);
        }
        const createResult = await calendarModule.createEvent(
          parsed.title,
          parsed.startDate,
          parsed.endDate,
          parsed.location,
          parsed.notes,
          parsed.isAllDay,
          parsed.calendarName,
        );
        const eventId = createResult.success && createResult.data ? createResult.data.eventId : null;
        return textResponse(
          createResult.success
            ? `${createResult.message || "Event created"} Event scheduled from ${new Date(parsed.startDate).toLocaleString()} to ${new Date(parsed.endDate).toLocaleString()}${eventId ? `\nEvent ID: ${eventId}` : ""}`
            : `Error creating event: ${createResult.message}`,
          !createResult.success,
        );
      }

      default:
        return textResponse(`Unknown calendar operation: ${parsed.operation}`, true);
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return textResponse(
      errorMessage.includes("access") ? errorMessage : `Error in calendar tool: ${errorMessage}`,
      true,
    );
  }
};