import { describe, it, expect } from "bun:test";
import notesModule from "../../utils/notes.js";

describe("Notes Integration Tests", () => {
  describe("getAllNotes", () => {
    it("should retrieve all notes from Notes app", async () => {
      const result = await notesModule.getAllNotes();
      
      expect(result.success).toBe(true);
      expect(Array.isArray(result.data)).toBe(true);
      console.log(`✅ Retrieved ${result.data?.length || 0} total notes`);
      
      if (result.data && result.data.length > 0) {
        for (const note of result.data.slice(0, 5)) {
          expect(typeof note.name).toBe("string");
          expect(typeof note.content).toBe("string");
          console.log(`  - "${note.name}" (${note.content.length} chars)`);
        }
      }
    }, 15000);
  });

  describe("findNote", () => {
    it("should find notes by search text", async () => {
      const result = await notesModule.findNote("test");
      
      expect(result.success).toBe(true);
      expect(Array.isArray(result.data)).toBe(true);
      
      if (result.data && result.data.length > 0) {
        console.log(`✅ Found ${result.data.length} notes matching "test"`);
        for (const note of result.data.slice(0, 3)) {
          console.log(`  - "${note.name}"`);
        }
      } else {
        console.log("ℹ️ No notes found matching 'test'");
      }
    }, 15000);

    it("should handle search with no results", async () => {
      const result = await notesModule.findNote("VeryUniqueSearchTerm12345");
      
      expect(result.success).toBe(true);
      expect(Array.isArray(result.data)).toBe(true);
      expect(result.data?.length).toBe(0);
      
      console.log("✅ Handled search with no results correctly");
    }, 10000);

    it("should handle empty search text gracefully", async () => {
      const result = await notesModule.findNote("");
      
      expect(result.success).toBe(true);
      expect(Array.isArray(result.data)).toBe(true);
      console.log("✅ Handled empty search text correctly");
    }, 5000);
  });

  describe("requestNotesAccess", () => {
    it("should check notes access status", async () => {
      const result = await notesModule.requestNotesAccess();
      
      expect(typeof result.hasAccess).toBe("boolean");
      expect(typeof result.message).toBe("string");
      
      if (result.hasAccess) {
        console.log("✅ Notes access is granted");
      } else {
        console.log(`ℹ️ Notes access not available: ${result.message}`);
      }
    }, 10000);
  });
});
