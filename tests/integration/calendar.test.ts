import { describe, it, expect } from "bun:test";
import { assertValidDate } from "../helpers/test-utils.js";
import calendarModule from "../../utils/calendar.js";

describe("Calendar Integration Tests", () => {
  describe("getEvents", () => {
    it("should retrieve calendar events for next week", async () => {
      const result = await calendarModule.getEvents(10);
      
      expect(result.success).toBeDefined();
      
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
        console.log(`Found ${result.data.length} events in the next 7 days`);
        
        if (result.data.length > 0) {
          for (const event of result.data) {
            expect(typeof event.title).toBe("string");
            expect(typeof event.calendarName).toBe("string");
            expect(event.title.length).toBeGreaterThan(0);
            
            if (event.startDate) {
              assertValidDate(event.startDate);
            }
            if (event.endDate) {
              assertValidDate(event.endDate);
            }
            
            console.log(`  - "${event.title}" (${event.calendarName})`);
            if (event.startDate && event.endDate) {
              const startDate = new Date(event.startDate);
              const endDate = new Date(event.endDate);
              console.log(`    ${startDate.toLocaleString()} - ${endDate.toLocaleString()}`);
            }
            if (event.location) {
              console.log(`    Location: ${event.location}`);
            }
          }
        } else {
          console.log("ℹ️ No upcoming events found - this is normal");
        }
      } else {
        console.log(`ℹ️ Could not get events: ${result.message}`);
      }
    }, 20000);

    it("should retrieve events with custom date range", async () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(0, 0, 0, 0);
      
      const nextWeek = new Date(tomorrow);
      nextWeek.setDate(tomorrow.getDate() + 7);
      nextWeek.setHours(23, 59, 59, 999);
      
      const result = await calendarModule.getEvents(
        20,
        tomorrow.toISOString(),
        nextWeek.toISOString()
      );
      
      expect(result.success).toBeDefined();
      
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
        console.log(`Found ${result.data.length} events between ${tomorrow.toLocaleDateString()} and ${nextWeek.toLocaleDateString()}`);
        
        if (result.data.length > 0) {
          for (const event of result.data) {
            if (event.startDate) {
              const eventDate = new Date(event.startDate);
              expect(eventDate.getTime()).toBeGreaterThanOrEqual(tomorrow.getTime());
              expect(eventDate.getTime()).toBeLessThanOrEqual(nextWeek.getTime());
            }
          }
          console.log("✅ All events are within the specified date range");
        }
      }
    }, 15000);

    it("should limit event count correctly", async () => {
      const limit = 3;
      const result = await calendarModule.getEvents(limit);
      
      expect(result.success).toBeDefined();
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
        expect(result.data.length).toBeLessThanOrEqual(limit);
        console.log(`Requested ${limit} events, got ${result.data.length}`);
      }
    }, 15000);
  });

  describe("searchEvents", () => {
    it("should search for events by title", async () => {
      const result = await calendarModule.searchEvents("meeting", 10);
      
      expect(result.success).toBeDefined();
      
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
        
        if (result.data.length > 0) {
          console.log(`✅ Found ${result.data.length} events matching "meeting"`);
          for (const event of result.data.slice(0, 3)) {
            console.log(`  - "${event.title}" (${event.calendarName})`);
          }
        } else {
          console.log("ℹ️ No events found matching 'meeting'");
        }
      }
    }, 20000);

    it("should handle search with no results", async () => {
      const result = await calendarModule.searchEvents("VeryUniqueEventTitle12345", 5);
      
      expect(result.success).toBeDefined();
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
        expect(result.data.length).toBe(0);
      }
      
      console.log("✅ Handled search with no results correctly");
    }, 15000);

    it("should handle empty search text gracefully", async () => {
      const result = await calendarModule.searchEvents("", 5);
      
      expect(result.success).toBeDefined();
      if (result.success && result.data) {
        expect(Array.isArray(result.data)).toBe(true);
      }
      console.log("✅ Handled empty search text correctly");
    }, 10000);
  });

  describe("requestCalendarAccess", () => {
    it("should check calendar access status", async () => {
      const result = await calendarModule.requestCalendarAccess();
      
      expect(typeof result.hasAccess).toBe("boolean");
      expect(typeof result.message).toBe("string");
      
      if (result.hasAccess) {
        console.log("✅ Calendar access is granted");
      } else {
        console.log(`ℹ️ Calendar access not available: ${result.message}`);
      }
    }, 10000);
  });
});
