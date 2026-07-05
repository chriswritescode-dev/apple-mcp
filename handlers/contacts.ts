import { type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { ContactsSchema } from "../schemas.js";
import type { ToolHandler } from "./types.js";

async function loadContacts() {
  return (await import("../utils/contacts.js")).default;
}

function textResponse(text: string, isError = false): CallToolResult {
  return {
    content: [{ type: "text", text }],
    isError,
  };
}

function formatContactSummary(c: { firstName: string; lastName: string; phones: string[]; id: string }): string {
  const name = [c.firstName, c.lastName].filter(Boolean).join(" ") || "(No name)";
  const phones = c.phones.length > 0 ? c.phones.join(", ") : "(No phone)";
  return `${name} | ${phones} | ID: ${c.id}`;
}

export const handleContacts: ToolHandler = async (args) => {
  const parsed = ContactsSchema.parse(args);
  const contactsModule = await loadContacts();

  switch (parsed.operation) {
    case "search": {
      if (!parsed.name) {
        return textResponse("Name is required for search operation", true);
      }
      const result = await contactsModule.searchContacts(parsed.name, parsed.limit);
      if (!result.success) {
        return textResponse(result.message || "Error searching contacts", true);
      }
      const contacts = result.data || [];
      if (contacts.length === 0) {
        return textResponse(`No contacts found matching "${parsed.name}". Try a different name or use 'list' operation to see all contacts.`);
      }
      const formatted = contacts.map(formatContactSummary);
      return textResponse(`Found ${contacts.length} contact(s) matching "${parsed.name}":\n\n${formatted.join("\n")}`);
    }

    case "list": {
      const result = await contactsModule.listContacts(parsed.limit);
      if (!result.success) {
        return textResponse(result.message || "Error listing contacts", true);
      }
      const contacts = result.data || [];
      if (contacts.length === 0) {
        return textResponse("No contacts found in the address book. Please make sure you have granted access to Contacts.");
      }
      const formatted = contacts.map(formatContactSummary);
      return textResponse(`Found ${contacts.length} contacts:\n\n${formatted.join("\n")}`);
    }

    case "get": {
      if (!parsed.contactId) {
        return textResponse("Contact ID is required for get operation", true);
      }
      const result = await contactsModule.getContactDetails(parsed.contactId);
      if (!result.success) {
        return textResponse(result.message || "Error getting contact details", true);
      }
      const contact = result.data!;
      const lines: string[] = [];
      const fullName = [contact.firstName, contact.lastName].filter(Boolean).join(" ");
      lines.push(`Name: ${fullName || "(No name)"}`);
      if (contact.nickname) lines.push(`Nickname: ${contact.nickname}`);
      if (contact.organization) lines.push(`Organization: ${contact.organization}`);
      if (contact.jobTitle) lines.push(`Job Title: ${contact.jobTitle}`);
      if (contact.birthday) lines.push(`Birthday: ${contact.birthday}`);
      if (contact.phones.length > 0) {
        lines.push(`\nPhones:`);
        contact.phones.forEach((p) => lines.push(`  ${p.label}: ${p.value}`));
      }
      if (contact.emails.length > 0) {
        lines.push(`\nEmails:`);
        contact.emails.forEach((e) => lines.push(`  ${e.label}: ${e.value}`));
      }
      if (contact.addresses.length > 0) {
        lines.push(`\nAddresses:`);
        contact.addresses.forEach((a) => {
          const addrParts = [a.street, a.city, a.state, a.zip, a.country].filter(Boolean);
          lines.push(`  ${a.label}: ${addrParts.join(", ")}`);
        });
      }
      if (contact.note) lines.push(`\nNotes: ${contact.note}`);
      return textResponse(lines.join("\n"));
    }

    default:
      return textResponse(`Unknown operation: ${parsed.operation}`, true);
  }
};