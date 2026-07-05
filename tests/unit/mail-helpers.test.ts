import { describe, it, expect } from "bun:test";
import mailModule from "../../utils/mail.js";

// Minimal shape matching EmailMessage for testing
interface MockEmail {
  id?: string;
  subject?: string;
  sender?: string;
  senderAddress?: string;
  recipients?: string[];
  dateSent?: string;
  dateReceived?: string;
  content?: string;
  isRead?: boolean;
  mailbox?: string;
  accountName?: string;
}

describe("buildSearchPredicate", () => {
  it("should default to subject and sender when searchIn is undefined", () => {
    const result = mailModule.buildSearchPredicate("invoice", undefined);
    expect(result).toContain('subject contains "invoice"');
    expect(result).toContain('sender contains "invoice"');
    expect(result).not.toContain("content");
    const parts = result.split(" or ");
    expect(parts).toHaveLength(2);
  });

  it("should return exactly one field when searchIn has a single field", () => {
    const result = mailModule.buildSearchPredicate("invoice", ["subject"]);
    expect(result).toBe('subject contains "invoice"');
    expect(result).not.toContain(" or ");
  });

  it("should return two fields joined by 'or' when searchIn has two fields", () => {
    const result = mailModule.buildSearchPredicate("invoice", ["subject", "sender"]);
    expect(result).toContain('subject contains "invoice"');
    expect(result).toContain('sender contains "invoice"');
    expect(result).not.toContain("content");
    const parts = result.split(" or ");
    expect(parts).toHaveLength(2);
  });

  it("should fall back to subject and sender when searchIn is an empty array", () => {
    const result = mailModule.buildSearchPredicate("invoice", []);
    expect(result).toContain('subject contains "invoice"');
    expect(result).toContain('sender contains "invoice"');
    expect(result).not.toContain("content");
    const parts = result.split(" or ");
    expect(parts).toHaveLength(2);
  });

  it("should escape double quotes in the search term", () => {
    const result = mailModule.buildSearchPredicate('a"b', ["subject"]);
    expect(result).toBe('subject contains "a\\"b"');
  });

  it("should NOT lowercase the search term", () => {
    const result = mailModule.buildSearchPredicate("Apple", ["subject"]);
    expect(result).toBe('subject contains "Apple"');
  });
});

describe("sortAndLimitEmails", () => {
  const makeEmail = (overrides: Partial<MockEmail>): MockEmail => ({
    id: "1",
    subject: "Test",
    sender: "a@b.com",
    senderAddress: "a@b.com",
    recipients: [],
    dateSent: "2024-01-01",
    dateReceived: "2024-01-01",
    content: "Hello",
    isRead: false,
    mailbox: "INBOX",
    accountName: "iCloud",
    ...overrides,
  });

  it("should sort by dateReceived descending (newest first)", () => {
    const emails: any = [
      makeEmail({ id: "1", dateReceived: "2024-01-01" }),
      makeEmail({ id: "2", dateReceived: "2024-03-01" }),
      makeEmail({ id: "3", dateReceived: "2024-02-01" }),
    ];
    const result = mailModule.sortAndLimitEmails(emails);
    expect(result.map((e: any) => e.id)).toEqual(["2", "3", "1"]);
  });

  it("should apply limit AFTER sorting", () => {
    const emails: any = [
      makeEmail({ id: "1", dateReceived: "2024-01-01" }),
      makeEmail({ id: "2", dateReceived: "2024-03-01" }),
      makeEmail({ id: "3", dateReceived: "2024-02-01" }),
    ];
    const result = mailModule.sortAndLimitEmails(emails, 2);
    expect(result).toHaveLength(2);
    expect(result.map((e: any) => e.id)).toEqual(["2", "3"]);
  });

  it("should fall back to dateSent when dateReceived is empty", () => {
    const emails: any = [
      makeEmail({ id: "1", dateReceived: "", dateSent: "2024-01-01" }),
      makeEmail({ id: "2", dateReceived: "", dateSent: "2024-03-01" }),
      makeEmail({ id: "3", dateReceived: "", dateSent: "2024-02-01" }),
    ];
    const result = mailModule.sortAndLimitEmails(emails);
    expect(result.map((e: any) => e.id)).toEqual(["2", "3", "1"]);
  });

  it("should fall back to dateSent when dateReceived is missing", () => {
    const emails: any = [
      makeEmail({ id: "1", dateReceived: undefined, dateSent: "2024-01-01" }),
      makeEmail({ id: "2", dateReceived: undefined, dateSent: "2024-03-01" }),
      makeEmail({ id: "3", dateReceived: undefined, dateSent: "2024-02-01" }),
    ];
    const result = mailModule.sortAndLimitEmails(emails);
    expect(result.map((e: any) => e.id)).toEqual(["2", "3", "1"]);
  });

  it("should handle unparseable dates without throwing, sorting them last", () => {
    const emails: any = [
      makeEmail({ id: "1", dateReceived: "2024-02-01" }),
      makeEmail({ id: "2", dateReceived: "not a date" }),
      makeEmail({ id: "3", dateReceived: "2024-03-01" }),
    ];
    const result = mailModule.sortAndLimitEmails(emails);
    expect(result.map((e: any) => e.id)).toEqual(["3", "1", "2"]);
  });

  it("should return all items sorted when limit is undefined", () => {
    const emails: any = [
      makeEmail({ id: "1", dateReceived: "2024-01-01" }),
      makeEmail({ id: "2", dateReceived: "2024-03-01" }),
      makeEmail({ id: "3", dateReceived: "2024-02-01" }),
    ];
    const result = mailModule.sortAndLimitEmails(emails);
    expect(result).toHaveLength(3);
    expect(result.map((e: any) => e.id)).toEqual(["2", "3", "1"]);
  });

  it("should return empty array when limit is 0", () => {
    const emails: any = [
      makeEmail({ id: "1", dateReceived: "2024-01-01" }),
    ];
    const result = mailModule.sortAndLimitEmails(emails, 0);
    expect(result).toEqual([]);
  });

  it("should return empty array when limit is negative", () => {
    const emails: any = [
      makeEmail({ id: "1", dateReceived: "2024-01-01" }),
    ];
    const result = mailModule.sortAndLimitEmails(emails, -5);
    expect(result).toEqual([]);
  });

  it("should not mutate the original array", () => {
    const emails: any = [
      makeEmail({ id: "1", dateReceived: "2024-01-01" }),
      makeEmail({ id: "2", dateReceived: "2024-03-01" }),
    ];
    const originalOrder = emails.map((e: any) => e.id);
    mailModule.sortAndLimitEmails(emails);
    expect(emails.map((e: any) => e.id)).toEqual(originalOrder);
  });
});
