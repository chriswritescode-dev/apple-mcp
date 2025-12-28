import { describe, it, expect } from "bun:test";
import { TEST_DATA } from "../fixtures/test-data.js";
import { assertValidDate } from "../helpers/test-utils.js";
import messagesModule from "../../utils/message.js";

describe("Messages Integration Tests", () => {
  describe("readMessages", () => {
    it("should read messages from test phone number", async () => {
      const result = await messagesModule.readMessages(TEST_DATA.PHONE_NUMBER, 10);
      
      expect(result.success).toBeDefined();
      
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
        console.log(`Found ${result.data.length} messages for ${TEST_DATA.PHONE_NUMBER}`);
        
        if (result.data.length > 0) {
          for (const message of result.data) {
            expect(typeof message.content).toBe("string");
            expect(typeof message.sender).toBe("string");
            expect(typeof message.is_from_me).toBe("boolean");
            assertValidDate(message.date);
            
            console.log(`Message from ${message.is_from_me ? 'me' : message.sender}: ${message.content.substring(0, 50)}...`);
          }
        } else {
          console.log("No messages found - this may be expected if no conversation exists");
        }
      } else {
        console.log(`ℹ️ Could not read messages: ${result.message}`);
      }
    }, 15000);

    it("should handle non-existent phone number gracefully", async () => {
      const result = await messagesModule.readMessages("+1 9999999999", 5);
      
      expect(result.success).toBeDefined();
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
        expect(result.data.length).toBe(0);
      }
      console.log("✅ Handled non-existent phone number correctly");
    }, 10000);

    it("should limit message count correctly", async () => {
      const limit = 3;
      const result = await messagesModule.readMessages(TEST_DATA.PHONE_NUMBER, limit);
      
      expect(result.success).toBeDefined();
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
        expect(result.data.length).toBeLessThanOrEqual(limit);
        console.log(`Requested ${limit} messages, got ${result.data.length}`);
      }
    }, 10000);
  });

  describe("getUnreadMessages", () => {
    it("should retrieve unread messages", async () => {
      const result = await messagesModule.getUnreadMessages(10);
      
      expect(result.success).toBeDefined();
      
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
        console.log(`Found ${result.data.length} unread messages`);
        
        if (result.data.length > 0) {
          for (const message of result.data) {
            expect(typeof message.content).toBe("string");
            expect(typeof message.sender).toBe("string");
            expect(message.is_from_me).toBe(false);
            assertValidDate(message.date);
            
            console.log(`Unread from ${message.sender}: ${message.content.substring(0, 50)}...`);
          }
        } else {
          console.log("No unread messages found - this is normal");
        }
      }
    }, 15000);

    it("should limit unread message count correctly", async () => {
      const limit = 5;
      const result = await messagesModule.getUnreadMessages(limit);
      
      expect(result.success).toBeDefined();
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
        expect(result.data.length).toBeLessThanOrEqual(limit);
        console.log(`Requested ${limit} unread messages, got ${result.data.length}`);
      }
    }, 10000);
  });

  describe("requestMessagesAccess", () => {
    it("should check messages access status", async () => {
      const result = await messagesModule.requestMessagesAccess();
      
      expect(typeof result.hasAccess).toBe("boolean");
      expect(typeof result.message).toBe("string");
      
      if (result.hasAccess) {
        console.log("✅ Messages access is granted");
      } else {
        console.log(`ℹ️ Messages access not available: ${result.message}`);
      }
    }, 10000);
  });
});
