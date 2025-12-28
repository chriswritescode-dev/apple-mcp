import { describe, it, expect } from "bun:test";
import contactsModule from "../../utils/contacts.js";

describe("Contacts Simple Tests", () => {
	describe("listContacts", () => {
		it("should list contacts without error", async () => {
			const result = await contactsModule.listContacts(5);

			expect(result.success).toBe(true);

			if (result.success && result.data) {
				expect(Array.isArray(result.data)).toBe(true);
				console.log(`Listed ${result.data.length} contacts`);

				for (const contact of result.data) {
					expect(typeof contact.id).toBe("string");
					expect(typeof contact.firstName).toBe("string");
					expect(typeof contact.lastName).toBe("string");
					expect(Array.isArray(contact.phones)).toBe(true);
				}
			}
		}, 30000);
	});

	describe("searchContacts", () => {
		it("should search contacts by name", async () => {
			const listResult = await contactsModule.listContacts(1);
			if (!listResult.success || !listResult.data || listResult.data.length === 0) {
				console.log("No contacts to search, skipping test");
				return;
			}

			const firstName = listResult.data[0].firstName;
			if (!firstName) {
				console.log("First contact has no first name, skipping test");
				return;
			}

			const result = await contactsModule.searchContacts(firstName, 5);

			expect(result.success).toBe(true);

			if (result.success && result.data) {
				expect(Array.isArray(result.data)).toBe(true);
				expect(result.data.length).toBeGreaterThan(0);
				console.log(`Search for "${firstName}" returned ${result.data.length} results`);
			}
		}, 15000);

		it("should return empty array for non-existent name", async () => {
			const result = await contactsModule.searchContacts("NonExistentName12345XYZ", 5);

			expect(result.success).toBe(true);
			expect(result.data).toEqual([]);
		}, 15000);
	});

	describe("getContactDetails", () => {
		it("should get full details for a contact", async () => {
			const listResult = await contactsModule.listContacts(1);
			if (!listResult.success || !listResult.data || listResult.data.length === 0) {
				console.log("No contacts available, skipping test");
				return;
			}

			const contactId = listResult.data[0].id;
			if (!contactId) {
				console.log("First contact has no ID, skipping test");
				return;
			}

			const result = await contactsModule.getContactDetails(contactId);

			expect(result.success).toBe(true);

			if (result.success && result.data) {
				expect(result.data.id).toBe(contactId);
				expect(typeof result.data.firstName).toBe("string");
				expect(typeof result.data.lastName).toBe("string");
				expect(Array.isArray(result.data.phones)).toBe(true);
				expect(Array.isArray(result.data.emails)).toBe(true);
				expect(Array.isArray(result.data.addresses)).toBe(true);
				console.log(`Got details for contact: ${result.data.firstName} ${result.data.lastName}`);
			}
		}, 15000);

		it("should fail for invalid contact ID", async () => {
			const result = await contactsModule.getContactDetails("invalid-id-12345");

			expect(result.success).toBe(false);
			expect(result.message).toBeDefined();
		}, 15000);

		it("should fail for empty contact ID", async () => {
			const result = await contactsModule.getContactDetails("");

			expect(result.success).toBe(false);
			expect(result.message).toBe("Contact ID is required");
		}, 5000);
	});

	describe("Legacy Functions (used internally)", () => {
		it("should find number by name (legacy)", async () => {
			const result = await contactsModule.findNumber("");

			expect(result.success).toBe(true);
			if (result.success && result.data) {
				expect(Array.isArray(result.data)).toBe(true);
			}
		}, 10000);
	});
});
