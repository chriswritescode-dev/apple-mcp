import type { ToolHandler } from "./types.js";
import { handleContacts } from "./contacts.js";
import { handleNotes } from "./notes.js";
import { handleMessages } from "./messages.js";
import { handleMail } from "./mail.js";
import { handleReminders } from "./reminders.js";
import { handleCalendar } from "./calendar.js";
import { handleMaps } from "./maps.js";

const handlers: Record<string, ToolHandler> = {
  contacts: handleContacts,
  notes: handleNotes,
  messages: handleMessages,
  mail: handleMail,
  reminders: handleReminders,
  calendar: handleCalendar,
  maps: handleMaps,
};

export default handlers;