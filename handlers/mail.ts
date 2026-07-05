import { type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { MailSchema } from "../schemas.js";
import type { ToolHandler } from "./types.js";

async function loadMail() {
  return (await import("../utils/mail.js")).default;
}

function textResponse(text: string, isError = false): CallToolResult {
  return {
    content: [{ type: "text", text }],
    isError,
  };
}

function formatEmailSummary(email: {
  id: string;
  dateSent: string;
  sender: string;
  accountName: string;
  mailbox: string;
  subject: string;
  content: string;
  isRead?: boolean;
}): string {
  const readLine = email.isRead !== undefined ? `\nRead: ${email.isRead ? "Yes" : "No"}` : "";
  return `ID: ${email.id}\n[${email.dateSent}] From: ${email.sender}\nAccount: ${email.accountName}\nMailbox: ${email.mailbox}\nSubject: ${email.subject}${readLine}\n${email.content}`;
}

export const handleMail: ToolHandler = async (args) => {
  const parsed = MailSchema.parse(args);
  const mailModule = await loadMail();

  try {
    switch (parsed.operation) {
      case "unread": {
        const emails = await mailModule.getUnreadMails({
          account: parsed.account,
          mailbox: parsed.mailbox,
          limit: parsed.limit,
        });
        if (emails.length === 0) {
          return textResponse(
            `No unread emails found${parsed.account ? ` in account "${parsed.account}"` : ""}${parsed.mailbox ? ` in mailbox "${parsed.mailbox}"` : ""}`,
          );
        }
        const formatted = emails.map(formatEmailSummary);
        return textResponse(
          `Found ${emails.length} unread email(s)${parsed.account ? ` in account "${parsed.account}"` : ""}${parsed.mailbox ? ` in mailbox "${parsed.mailbox}"` : ""}:\n\n${formatted.join("\n\n---\n\n")}`,
        );
      }

      case "search": {
        if (!parsed.searchTerm) {
          return textResponse("Search term is required for search operation", true);
        }
        const emails = await mailModule.searchMails(parsed.searchTerm, {
          account: parsed.account,
          mailbox: parsed.mailbox,
          limit: parsed.limit,
          searchIn: parsed.searchIn,
        });
        if (emails.length === 0) {
          return textResponse(
            `No emails found matching "${parsed.searchTerm}"${parsed.account ? ` in account "${parsed.account}"` : ""}${parsed.mailbox ? ` in mailbox "${parsed.mailbox}"` : ""}`,
          );
        }
        const formatted = emails.map(formatEmailSummary);
        return textResponse(
          `Found ${emails.length} email(s) matching "${parsed.searchTerm}"${parsed.account ? ` in account "${parsed.account}"` : ""}${parsed.mailbox ? ` in mailbox "${parsed.mailbox}"` : ""}:\n\n${formatted.join("\n\n---\n\n")}`,
        );
      }

      case "send": {
        if (!parsed.to || !parsed.subject || !parsed.body) {
          return textResponse("Recipient (to), subject, and body are required for send operation", true);
        }
        const result = await mailModule.sendMail({
          to: parsed.to,
          subject: parsed.subject,
          body: parsed.body,
          cc: parsed.cc,
          bcc: parsed.bcc,
          fromAccount: parsed.account,
        });
        return textResponse(result.message, !result.success);
      }

      case "mailboxes": {
        if (parsed.account) {
          const mailboxes = await mailModule.getMailboxesForAccount(parsed.account);
          if (mailboxes.length === 0) {
            return textResponse(`No mailboxes found for account "${parsed.account}". Make sure the account name is correct.`);
          }
          const formatted = mailboxes.map(
            (mb: { name: string; unreadCount: number; messageCount: number }) =>
              `${mb.name} (${mb.unreadCount} unread, ${mb.messageCount} total)`,
          );
          return textResponse(`Found ${mailboxes.length} mailboxes for account "${parsed.account}":\n\n${formatted.join("\n")}`);
        }
        const mailboxes = await mailModule.getMailboxes();
        if (mailboxes.length === 0) {
          return textResponse("No mailboxes found. Make sure Mail app is running and properly configured.");
        }
        const formatted = mailboxes.map(
          (mb: { accountName: string; name: string; unreadCount: number; messageCount: number }) =>
            `[${mb.accountName}] ${mb.name} (${mb.unreadCount} unread, ${mb.messageCount} total)`,
        );
        return textResponse(`Found ${mailboxes.length} mailboxes across all accounts:\n\n${formatted.join("\n")}`);
      }

      case "accounts": {
        const accounts = await mailModule.getAccounts();
        if (accounts.length === 0) {
          return textResponse("No email accounts found. Make sure Mail app is configured with at least one account.");
        }
        const formatted = accounts.map(
          (acct: { name: string; type: string; email?: string; enabled: boolean }) =>
            `${acct.name} (${acct.type})${acct.email ? ` - ${acct.email}` : ""}${!acct.enabled ? " [disabled]" : ""}`,
        );
        return textResponse(`Found ${accounts.length} email account(s):\n\n${formatted.join("\n")}`);
      }

      case "latest": {
        const emails = await mailModule.getLatestMails({
          account: parsed.account,
          mailbox: parsed.mailbox,
          limit: parsed.limit,
        });
        if (emails.length === 0) {
          return textResponse(
            `No emails found${parsed.account ? ` in account "${parsed.account}"` : ""}${parsed.mailbox ? ` in mailbox "${parsed.mailbox}"` : ""}`,
          );
        }
        const formatted = emails.map(formatEmailSummary);
        return textResponse(
          `Found ${emails.length} latest email(s)${parsed.account ? ` in account "${parsed.account}"` : ""}${parsed.mailbox ? ` in mailbox "${parsed.mailbox}"` : ""}:\n\n${formatted.join("\n\n---\n\n")}`,
        );
      }

      case "read": {
        if (!parsed.messageId) {
          return textResponse("messageId is required for read operation", true);
        }
        const message = await mailModule.getMessage({
          messageId: parsed.messageId,
          offset: parsed.offset,
          limit: parsed.limit,
        });
        if (!message) {
          return textResponse(`Message with ID ${parsed.messageId} not found`, true);
        }
        const header = `From: ${message.sender}\nTo: ${message.recipients.join(", ") || "(recipients not available)"}\nDate: ${message.dateSent}\nSubject: ${message.subject}\nAccount: ${message.accountName}\nMailbox: ${message.mailbox}\nRead: ${message.isRead ? "Yes" : "No"}\n\nContent (${message.offset + 1}-${message.offset + message.content.length} of ${message.contentLength} chars)${message.hasMore ? " [more available]" : ""}:\n\n`;
        return textResponse(header + message.content);
      }

      case "grep": {
        if (!parsed.messageId) {
          return textResponse("messageId is required for grep operation", true);
        }
        if (!parsed.pattern) {
          return textResponse("pattern is required for grep operation", true);
        }
        const result = await mailModule.searchMessageContent({
          messageId: parsed.messageId,
          pattern: parsed.pattern,
          contextLines: parsed.contextLines,
        });
        if (result.matches.length === 0) {
          return textResponse(`No matches found for pattern "${parsed.pattern}" in message ${parsed.messageId}`);
        }
        const formatted = result.matches.map(
          (m: { line: number; context: string }) => `Line ${m.line}:\n${m.context}`,
        );
        return textResponse(`Found ${result.matches.length} match(es) for "${parsed.pattern}":\n\n${formatted.join("\n\n---\n\n")}`);
      }

      default:
        return textResponse(`Unknown operation: ${parsed.operation}`, true);
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return textResponse(
      errorMessage.includes("access") ? errorMessage : `Error with mail operation: ${errorMessage}`,
      true,
    );
  }
};