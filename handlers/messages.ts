import { type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { MessagesSchema } from "../schemas.js";
import type { ToolHandler } from "./types.js";

async function loadMessages() {
  return (await import("../utils/message.js")).default;
}

async function loadContacts() {
  return (await import("../utils/contacts.js")).default;
}

function textResponse(text: string, isError = false): CallToolResult {
  return {
    content: [{ type: "text", text }],
    isError,
  };
}

export const handleMessages: ToolHandler = async (args) => {
  const parsed = MessagesSchema.parse(args);
  const messageModule = await loadMessages();

  switch (parsed.operation) {
    case "send": {
      if (!parsed.phoneNumber || !parsed.message) {
        return textResponse("Phone number and message are required for send operation", true);
      }
      await messageModule.sendMessage(parsed.phoneNumber, parsed.message);
      return textResponse(`Message sent to ${parsed.phoneNumber}`);
    }

    case "read": {
      if (!parsed.phoneNumber) {
        return textResponse("Phone number is required for read operation", true);
      }
      const readResult = await messageModule.readMessages(parsed.phoneNumber, parsed.limit);
      if (!readResult.success) {
        return textResponse(readResult.message || "Error reading messages", true);
      }
      const messages = readResult.data || [];
      if (messages.length === 0) {
        return textResponse("No messages found");
      }
      const formatted = messages.map(
        (msg: { date: string; is_from_me: boolean; sender: string; content: string }) =>
          `[${new Date(msg.date).toLocaleString()}] ${msg.is_from_me ? "Me" : msg.sender}: ${msg.content}`,
      );
      return textResponse(formatted.join("\n"));
    }

    case "schedule": {
      if (!parsed.phoneNumber || !parsed.message || !parsed.scheduledTime) {
        return textResponse("Phone number, message, and scheduled time are required for schedule operation", true);
      }
      const scheduleResult = await messageModule.scheduleMessage(
        parsed.phoneNumber,
        parsed.message,
        new Date(parsed.scheduledTime),
      );
      if (!scheduleResult.success) {
        return textResponse(scheduleResult.message || "Error scheduling message", true);
      }
      const scheduledMsg = scheduleResult.data!;
      return textResponse(`Message scheduled to be sent to ${parsed.phoneNumber} at ${scheduledMsg.scheduledTime}`);
    }

    case "unread": {
      const unreadResult = await messageModule.getUnreadMessages(parsed.limit);
      if (!unreadResult.success) {
        return textResponse(unreadResult.message || "Error getting unread messages", true);
      }
      const unreadMessages = unreadResult.data || [];

      const contactsModule = await loadContacts();
      const messagesWithNames = await Promise.all(
        unreadMessages.map(async (msg: { is_from_me: boolean; sender: string; date: string; content: string }) => {
          if (!msg.is_from_me) {
            const contactResult = await contactsModule.findContactByPhone(msg.sender);
            const contactName = contactResult.success ? contactResult.data : null;
            return {
              ...msg,
              displayName: contactName || msg.sender,
            };
          }
          return {
            ...msg,
            displayName: "Me",
          };
        }),
      );

      if (messagesWithNames.length === 0) {
        return textResponse("No unread messages found");
      }
      const formatted = messagesWithNames.map(
        (msg: { date: string; displayName: string; content: string }) =>
          `[${new Date(msg.date).toLocaleString()}] From ${msg.displayName}:\n${msg.content}`,
      );
      return textResponse(`Found ${messagesWithNames.length} unread message(s):\n\n${formatted.join("\n\n")}`);
    }

    default:
      return textResponse(`Unknown operation: ${parsed.operation}`, true);
  }
};