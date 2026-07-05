import { z } from "zod";

export const ContactsSchema = z.object({
  operation: z.enum(["search", "list", "get"]),
  name: z.string().optional(),
  contactId: z.string().optional(),
  limit: z.number().optional(),
});

export const NotesSchema = z.object({
  operation: z.enum(["search", "list", "create"]),
  searchText: z.string().optional(),
  title: z.string().optional(),
  body: z.string().optional(),
  folderName: z.string().optional(),
});

export const MessagesSchema = z.object({
  operation: z.enum(["send", "read", "schedule", "unread"]),
  phoneNumber: z.string().optional(),
  message: z.string().optional(),
  limit: z.number().optional(),
  scheduledTime: z.string().optional(),
});

export const MailSchema = z.object({
  operation: z.enum(["unread", "search", "send", "mailboxes", "accounts", "latest", "read", "grep"]),
  account: z.string().optional(),
  mailbox: z.string().optional(),
  limit: z.number().optional(),
  offset: z.number().optional(),
  searchTerm: z.string().optional(),
  searchIn: z.array(z.enum(["subject", "sender", "content"])).optional(),
  to: z.string().optional(),
  subject: z.string().optional(),
  body: z.string().optional(),
  cc: z.string().optional(),
  bcc: z.string().optional(),
  messageId: z.string().optional(),
  pattern: z.string().optional(),
  contextLines: z.number().optional(),
});

export const RemindersSchema = z.object({
  operation: z.enum(["list", "search", "open", "create", "listById"]),
  searchText: z.string().optional(),
  name: z.string().optional(),
  listName: z.string().optional(),
  listId: z.string().optional(),
  props: z.array(z.string()).optional(),
  notes: z.string().optional(),
  dueDate: z.string().optional(),
});

export const CalendarSchema = z.object({
  operation: z.enum(["search", "open", "list", "create"]),
  searchText: z.string().optional(),
  eventId: z.string().optional(),
  limit: z.number().optional(),
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
  title: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  location: z.string().optional(),
  notes: z.string().optional(),
  isAllDay: z.boolean().optional(),
  calendarName: z.string().optional(),
});

export const MapsSchema = z.object({
  operation: z.enum(["search", "save", "directions", "pin", "listGuides", "addToGuide", "createGuide"]),
  query: z.string().optional(),
  limit: z.number().optional(),
  name: z.string().optional(),
  address: z.string().optional(),
  fromAddress: z.string().optional(),
  toAddress: z.string().optional(),
  transportType: z.enum(["driving", "walking", "transit"]).optional(),
  guideName: z.string().optional(),
});