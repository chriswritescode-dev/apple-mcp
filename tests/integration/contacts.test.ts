import { describe, it, expect } from "bun:test";
import { TEST_DATA } from "../fixtures/test-data.js";
import { assertNotEmpty, assertValidPhoneNumber } from "../helpers/test-utils.js";
import contactsModule from "../../utils/contacts.js";

describe("Contacts Integration Tests", () => {
  describe("getAllNumbers", () => {
    it("should retrieve all contacts with phone numbers", async () => {
      const result = await contactsModule.getAllNumbers();
      
      expect(result.success).toBe(true);
      
      if (result.success && result.data) {
        const allNumbers = result.data;
        expect(typeof allNumbers).toBe("object");
        expect(allNumbers).not.toBeNull();
        
        const contactNames = Object.keys(allNumbers);
        console.log(`Found ${contactNames.length} contacts with phone numbers`);
        
        for (const [name, phoneNumbers] of Object.entries(allNumbers)) {
          expect(typeof name).toBe("string");
          expect(Array.isArray(phoneNumbers)).toBe(true);
          if (phoneNumbers.length > 0) {
            for (const phoneNumber of phoneNumbers) {
              expect(typeof phoneNumber).toBe("string");
              expect(phoneNumber.length).toBeGreaterThan(0);
            }
          }
        }
      }
    }, 15000);
  });

  describe("findNumber", () => {
    it("should find phone number for existing contact", async () => {
      const result = await contactsModule.findNumber("Test Contact");
      
      expect(result.success).toBe(true);
      
      if (result.success && result.data) {
        const phoneNumbers = result.data;
        if (phoneNumbers.length > 0) {
          assertNotEmpty(phoneNumbers, "Expected to find phone numbers for test contact");
          if (phoneNumbers[0]) {
            assertValidPhoneNumber(phoneNumbers[0]);
          }
          console.log(`Found phone numbers for test contact: ${phoneNumbers.join(", ")}`);
        } else {
          console.log("Test contact not found - this is expected if test contact hasn't been created yet");
        }
      }
    }, 10000);

    it("should return empty array for non-existent contact", async () => {
      const result = await contactsModule.findNumber("NonExistentContactName123456");
      
      expect(result.success).toBe(true);
      
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
        expect(result.data.length).toBe(0);
      }
    }, 10000);

    it("should handle partial name matches", async () => {
      const result = await contactsModule.findNumber("Test");
      
      expect(result.success).toBe(true);
      
      if (result.success && result.data) {
        const phoneNumbers = result.data;
        expect(Array.isArray(phoneNumbers)).toBe(true);
        
        if (phoneNumbers.length > 0) {
          console.log(`Found ${phoneNumbers.length} phone numbers for partial match 'Test'`);
          for (const phoneNumber of phoneNumbers) {
            expect(typeof phoneNumber).toBe("string");
          }
        }
      }
    }, 10000);
  });

  describe("findContactByPhone", () => {
    it("should find contact by phone number", async () => {
      const result = await contactsModule.findContactByPhone(TEST_DATA.PHONE_NUMBER);
      
      expect(result.success).toBe(true);
      
      if (result.success && result.data) {
        expect(typeof result.data).toBe("string");
        expect(result.data.length).toBeGreaterThan(0);
        console.log(`Found contact name for ${TEST_DATA.PHONE_NUMBER}: ${result.data}`);
      } else if (result.success && result.data === null) {
        console.log(`No contact found for ${TEST_DATA.PHONE_NUMBER} - this is expected if test contact doesn't exist`);
      }
    }, 10000);

    it("should return null for non-existent phone number", async () => {
      const result = await contactsModule.findContactByPhone("+1 9999999999");
      
      expect(result.success).toBe(true);
      expect(result.data).toBeNull();
    }, 10000);

    it("should handle different phone number formats", async () => {
      const testNumbers = [
        TEST_DATA.PHONE_NUMBER,
        TEST_DATA.PHONE_NUMBER.replace(/[^0-9]/g, ""),
        TEST_DATA.PHONE_NUMBER.replace("+1 ", ""),
        TEST_DATA.PHONE_NUMBER.replace(/\s/g, "")
      ];

      for (const phoneNumber of testNumbers) {
        const result = await contactsModule.findContactByPhone(phoneNumber);
        
        expect(result.success).toBe(true);
        
        if (result.success && result.data) {
          console.log(`Format ${phoneNumber} found contact: ${result.data}`);
        } else {
          console.log(`Format ${phoneNumber} did not find contact`);
        }
        
        expect(result.data === null || typeof result.data === "string").toBe(true);
      }
    }, 15000);
  });

  describe("Error Handling", () => {
    it("should handle empty string input gracefully", async () => {
      const result = await contactsModule.findNumber("");
      
      expect(result.success).toBe(true);
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
      }
    }, 5000);

    it("should handle null/undefined phone number search gracefully", async () => {
      const result1 = await contactsModule.findContactByPhone("");
      const result2 = await contactsModule.findContactByPhone("invalid");
      
      expect(result1.success).toBe(true);
      expect(result1.data).toBeNull();
      
      expect(result2.success).toBe(true);
      expect(result2.data).toBeNull();
    }, 5000);
  });
});
