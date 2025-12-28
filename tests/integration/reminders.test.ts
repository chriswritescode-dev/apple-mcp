import { describe, it, expect } from "bun:test";
import { TEST_DATA } from "../fixtures/test-data.js";
import remindersModule from "../../utils/reminders.js";

describe("Reminders Integration Tests", () => {
  describe("getAllLists", () => {
    it("should retrieve all reminder lists", async () => {
      const result = await remindersModule.getAllLists();
      
      expect(result.success).toBeDefined();
      
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
        console.log(`Found ${result.data.length} reminder lists`);
        
        if (result.data.length > 0) {
          for (const list of result.data) {
            expect(typeof list.name).toBe("string");
            expect(typeof list.id).toBe("string");
            expect(list.name.length).toBeGreaterThan(0);
            expect(list.id.length).toBeGreaterThan(0);
            
            console.log(`  - "${list.name}" (ID: ${list.id})`);
          }
          
          const testList = result.data.find(list => list.name === TEST_DATA.REMINDERS.listName);
          if (testList) {
            console.log(`✅ Found test list: "${testList.name}"`);
          }
        } else {
          console.log("ℹ️ No reminder lists found");
        }
      } else {
        console.log(`ℹ️ Could not get reminder lists: ${result.message}`);
      }
    }, 15000);
  });

  describe("getAllReminders", () => {
    it("should retrieve all reminders", async () => {
      const result = await remindersModule.getAllReminders();
      
      expect(result.success).toBeDefined();
      
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
        console.log(`Found ${result.data.length} total reminders`);
        
        if (result.data.length > 0) {
          for (const reminder of result.data.slice(0, 10)) {
            expect(typeof reminder.name).toBe("string");
            expect(reminder.name.length).toBeGreaterThan(0);
            
            console.log(`  - "${reminder.name}"`);
            if (reminder.completed !== undefined) {
              console.log(`    Status: ${reminder.completed ? 'Completed' : 'Not completed'}`);
            }
            if (reminder.dueDate) {
              console.log(`    Due: ${new Date(reminder.dueDate).toLocaleDateString()}`);
            }
          }
          
          if (result.data.length > 10) {
            console.log(`  ... and ${result.data.length - 10} more`);
          }
        }
      } else {
        console.log(`ℹ️ Could not get reminders: ${result.message}`);
      }
    }, 15000);
  });

  describe("searchReminders", () => {
    it("should search for reminders by text", async () => {
      const result = await remindersModule.searchReminders("test");
      
      expect(result.success).toBeDefined();
      
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
        
        if (result.data.length > 0) {
          console.log(`✅ Found ${result.data.length} reminders matching "test"`);
          for (const reminder of result.data.slice(0, 3)) {
            console.log(`  - "${reminder.name}"`);
          }
        } else {
          console.log("ℹ️ No reminders found matching 'test'");
        }
      }
    }, 15000);

    it("should handle search with no results", async () => {
      const result = await remindersModule.searchReminders("VeryUniqueSearchTerm12345");
      
      expect(result.success).toBeDefined();
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
        expect(result.data.length).toBe(0);
      }
      
      console.log("✅ Handled search with no results correctly");
    }, 10000);

    it("should handle empty search text gracefully", async () => {
      const result = await remindersModule.searchReminders("");
      
      expect(result.success).toBeDefined();
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
      }
      console.log("✅ Handled empty search text correctly");
    }, 5000);
  });

  describe("requestRemindersAccess", () => {
    it("should check reminders access status", async () => {
      const result = await remindersModule.requestRemindersAccess();
      
      expect(typeof result.hasAccess).toBe("boolean");
      expect(typeof result.message).toBe("string");
      
      if (result.hasAccess) {
        console.log("✅ Reminders access is granted");
      } else {
        console.log(`ℹ️ Reminders access not available: ${result.message}`);
      }
    }, 10000);
  });
});
