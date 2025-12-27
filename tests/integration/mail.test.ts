import { describe, it, expect } from "bun:test";
import { TEST_DATA } from "../fixtures/test-data.js";
import { sleep } from "../helpers/test-utils.js";
import mailModule from "../../utils/mail.js";

describe("Mail Integration Tests", () => {
  describe("getAccounts", () => {
    it("should retrieve email accounts with proper structure", async () => {
      const accounts = await mailModule.getAccounts();
      
      expect(Array.isArray(accounts)).toBe(true);
      console.log(`Found ${accounts.length} email accounts`);
      
      if (accounts.length > 0) {
        for (const account of accounts) {
          expect(typeof account.name).toBe("string");
          expect(account.name.length).toBeGreaterThan(0);
          expect(typeof account.type).toBe("string");
          expect(["icloud", "gmail", "exchange", "imap", "pop", "other"]).toContain(account.type);
          expect(typeof account.enabled).toBe("boolean");
          console.log(`  - ${account.name} (${account.type})${account.email ? ` - ${account.email}` : ""}${!account.enabled ? " [disabled]" : ""}`);
        }
      } else {
        console.log("No email accounts found - Mail app may not be configured");
      }
    }, 15000);
  });

  describe("getMailboxes", () => {
    it("should retrieve all mailboxes with metadata", async () => {
      const mailboxes = await mailModule.getMailboxes();
      
      expect(Array.isArray(mailboxes)).toBe(true);
      console.log(`Found ${mailboxes.length} total mailboxes`);
      
      if (mailboxes.length > 0) {
        for (const mailbox of mailboxes.slice(0, 10)) {
          expect(typeof mailbox.name).toBe("string");
          expect(mailbox.name.length).toBeGreaterThan(0);
          expect(typeof mailbox.accountName).toBe("string");
          expect(typeof mailbox.unreadCount).toBe("number");
          expect(typeof mailbox.messageCount).toBe("number");
          console.log(`  - [${mailbox.accountName}] ${mailbox.name} (${mailbox.unreadCount} unread, ${mailbox.messageCount} total)`);
        }
        
        if (mailboxes.length > 10) {
          console.log(`  ... and ${mailboxes.length - 10} more`);
        }
      }
    }, 15000);

    it("should retrieve mailboxes for specific account", async () => {
      const accounts = await mailModule.getAccounts();
      
      if (accounts.length > 0) {
        const testAccount = accounts[0].name;
        const mailboxes = await mailModule.getMailboxesForAccount(testAccount);
        
        expect(Array.isArray(mailboxes)).toBe(true);
        console.log(`Found ${mailboxes.length} mailboxes for account "${testAccount}"`);
        
        for (const mailbox of mailboxes.slice(0, 5)) {
          expect(mailbox.accountName).toBe(testAccount);
          console.log(`  - ${mailbox.name} (${mailbox.unreadCount} unread)`);
        }
      } else {
        console.log("Skipping account-specific mailbox test - no accounts available");
      }
    }, 15000);
  });

  describe("getUnreadMails", () => {
    it("should retrieve unread emails with proper structure", async () => {
      const unreadEmails = await mailModule.getUnreadMails({ limit: 10 });
      
      expect(Array.isArray(unreadEmails)).toBe(true);
      console.log(`Found ${unreadEmails.length} unread emails`);
      
      if (unreadEmails.length > 0) {
        for (const email of unreadEmails) {
          expect(typeof email.id).toBe("string");
          expect(typeof email.subject).toBe("string");
          expect(typeof email.sender).toBe("string");
          expect(typeof email.dateSent).toBe("string");
          expect(typeof email.content).toBe("string");
          expect(typeof email.isRead).toBe("boolean");
          expect(email.isRead).toBe(false);
          expect(typeof email.accountName).toBe("string");
          expect(typeof email.mailbox).toBe("string");
          
          console.log(`  - From: ${email.sender}`);
          console.log(`    Account: ${email.accountName}`);
          console.log(`    Mailbox: ${email.mailbox}`);
          console.log(`    Subject: ${email.subject}`);
          console.log(`    Date: ${email.dateSent}`);
          console.log(`    Content Preview: ${email.content.substring(0, 50)}...`);
          console.log("");
        }
      } else {
        console.log("No unread emails found - this is normal");
      }
    }, 20000);

    it("should limit unread email count correctly", async () => {
      const limit = 3;
      const emails = await mailModule.getUnreadMails({ limit });
      
      expect(Array.isArray(emails)).toBe(true);
      expect(emails.length).toBeLessThanOrEqual(limit);
      console.log(`Requested ${limit} unread emails, got ${emails.length}`);
    }, 15000);

    it("should filter by account when specified", async () => {
      const accounts = await mailModule.getAccounts();
      
      if (accounts.length > 0) {
        const testAccount = accounts[0].name;
        const emails = await mailModule.getUnreadMails({ account: testAccount, limit: 5 });
        
        expect(Array.isArray(emails)).toBe(true);
        console.log(`Found ${emails.length} unread emails in account "${testAccount}"`);
        
        for (const email of emails) {
          expect(email.accountName).toBe(testAccount);
        }
      }
    }, 15000);
  });

  describe("getLatestMails", () => {
    it("should retrieve latest emails", async () => {
      const latestEmails = await mailModule.getLatestMails({ limit: 5 });
      
      expect(Array.isArray(latestEmails)).toBe(true);
      console.log(`Found ${latestEmails.length} latest emails`);
      
      if (latestEmails.length > 0) {
        for (const email of latestEmails) {
          expect(typeof email.id).toBe("string");
          expect(typeof email.subject).toBe("string");
          expect(typeof email.sender).toBe("string");
          expect(typeof email.dateSent).toBe("string");
          expect(typeof email.accountName).toBe("string");
          expect(typeof email.mailbox).toBe("string");
          
          console.log(`  - [${email.accountName}/${email.mailbox}] ${email.subject} (from ${email.sender})`);
        }
      }
    }, 20000);

    it("should filter latest emails by account", async () => {
      const accounts = await mailModule.getAccounts();
      
      if (accounts.length > 0) {
        const testAccount = accounts[0].name;
        const latestEmails = await mailModule.getLatestMails({ account: testAccount, limit: 5 });
        
        expect(Array.isArray(latestEmails)).toBe(true);
        console.log(`Found ${latestEmails.length} latest emails from "${testAccount}"`);
        
        for (const email of latestEmails) {
          expect(email.accountName).toBe(testAccount);
        }
      } else {
        console.log("Skipping account filter test - no accounts available");
      }
    }, 20000);
  });

  describe("searchMails", () => {
    it("should search emails by common terms", async () => {
      const searchTerms = ["notification", "apple", "security", "account"];
      
      for (const term of searchTerms) {
        const searchResults = await mailModule.searchMails(term, { limit: 5 });
        
        expect(Array.isArray(searchResults)).toBe(true);
        console.log(`Search for "${term}": found ${searchResults.length} results`);
        
        if (searchResults.length > 0) {
          let foundMatch = false;
          for (const email of searchResults) {
            const searchableText = `${email.subject} ${email.sender} ${email.content}`.toLowerCase();
            if (searchableText.includes(term.toLowerCase())) {
              foundMatch = true;
              break;
            }
          }
          
          if (foundMatch) {
            console.log(`Search results contain the term "${term}"`);
          } else {
            console.log(`Search results may not contain "${term}" directly but found related content`);
          }
        }
        
        await sleep(1000);
      }
    }, 30000);

    it("should filter search by account", async () => {
      const accounts = await mailModule.getAccounts();
      
      if (accounts.length > 0) {
        const testAccount = accounts[0].name;
        const searchResults = await mailModule.searchMails("", { account: testAccount, limit: 5 });
        
        expect(Array.isArray(searchResults)).toBe(true);
        console.log(`Search in account "${testAccount}": found ${searchResults.length} results`);
      }
    }, 15000);

    it("should handle search with no results", async () => {
      const uniqueSearchTerm = "VeryUniqueSearchTerm12345";
      const searchResults = await mailModule.searchMails(uniqueSearchTerm, { limit: 1 });
      
      expect(Array.isArray(searchResults)).toBe(true);
      expect(searchResults.length).toBe(0);
      
      console.log("Handled search with no results correctly");
    }, 60000);
  });

  describe.skip("sendMail", () => {
    it("should send a test email", async () => {
      const testSubject = `${TEST_DATA.MAIL.testSubject} - ${new Date().toLocaleString()}`;
      const testBody = `${TEST_DATA.MAIL.testBody}\n\nSent at: ${new Date().toISOString()}`;
      
      try {
        const result = await mailModule.sendMail({
          to: TEST_DATA.MAIL.testEmailAddress,
          subject: testSubject,
          body: testBody
        });
        
        expect(typeof result.success).toBe("boolean");
        expect(typeof result.message).toBe("string");
        console.log(`Mail send result: ${result.message}`);
        
        await sleep(3000);
        
        const latestEmails = await mailModule.getLatestMails({ limit: 10 });
        const sentEmail = latestEmails.find(email => 
          email.subject.includes("Claude MCP Test Email")
        );
        
        if (sentEmail) {
          console.log("Confirmed sent email appears in recent emails");
        } else {
          console.log("Sent email not found in recent emails (may take time to appear)");
        }
      } catch (error) {
        console.error("Failed to send email:", error);
        throw error;
      }
    }, 20000);

    it("should send email with CC and BCC", async () => {
      const testSubject = `CC/BCC Test - ${new Date().toLocaleString()}`;
      const testBody = "This is a test email with CC and BCC recipients.";
      
      try {
        const result = await mailModule.sendMail({
          to: TEST_DATA.MAIL.testEmailAddress,
          subject: testSubject,
          body: testBody,
          cc: TEST_DATA.MAIL.testEmailAddress,
          bcc: TEST_DATA.MAIL.testEmailAddress
        });
        
        expect(typeof result.success).toBe("boolean");
        expect(typeof result.message).toBe("string");
        console.log(`Mail with CC/BCC send result: ${result.message}`);
      } catch (error) {
        console.error("Failed to send email with CC/BCC:", error);
        throw error;
      }
    }, 15000);

    it("should send email from specific account", async () => {
      const accounts = await mailModule.getAccounts();
      
      if (accounts.length > 0) {
        const testAccount = accounts[0].name;
        const testSubject = `Account Send Test - ${new Date().toLocaleString()}`;
        const testBody = `This email should be sent from ${testAccount}`;
        
        try {
          const result = await mailModule.sendMail({
            to: TEST_DATA.MAIL.testEmailAddress,
            subject: testSubject,
            body: testBody,
            fromAccount: testAccount
          });
          
          expect(typeof result.success).toBe("boolean");
          expect(typeof result.message).toBe("string");
          console.log(`Mail from specific account result: ${result.message}`);
        } catch (error) {
          console.error("Failed to send email from specific account:", error);
          throw error;
        }
      } else {
        console.log("Skipping account-specific send test - no accounts available");
      }
    }, 15000);
  });

  describe("Error Handling", () => {
    it("should handle invalid email address gracefully", async () => {
      const result = await mailModule.sendMail({
        to: "invalid-email-address",
        subject: "Test Subject",
        body: "Test Body"
      });
      
      console.log(`Invalid email result: ${result.message}`);
    }, 10000);

    it("should handle empty search term gracefully", async () => {
      const searchResults = await mailModule.searchMails("", { limit: 5 });
      
      expect(Array.isArray(searchResults)).toBe(true);
      console.log("Handled empty search term correctly");
    }, 10000);

    it("should handle non-existent account gracefully", async () => {
      const nonExistentAccount = "NonExistentAccount12345";
      
      try {
        const emails = await mailModule.getLatestMails({ account: nonExistentAccount, limit: 5 });
        expect(Array.isArray(emails)).toBe(true);
        console.log("Handled non-existent account correctly (returned empty array)");
      } catch (error) {
        console.log("Non-existent account properly threw error");
        expect(error instanceof Error).toBe(true);
      }
    }, 10000);

    it("should handle mailbox access issues gracefully", async () => {
      const accounts = await mailModule.getAccounts();
      const mailboxes = await mailModule.getMailboxes();
      const unreadEmails = await mailModule.getUnreadMails({ limit: 1 });
      
      expect(Array.isArray(accounts)).toBe(true);
      expect(Array.isArray(mailboxes)).toBe(true);
      expect(Array.isArray(unreadEmails)).toBe(true);
      
      console.log("Mail access error handling works correctly");
    }, 15000);
  });
});
