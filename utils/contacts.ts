import { runAppleScript } from "run-applescript";
import {
	escapeAppleScriptString,
	type OperationResult,
} from "./helpers.js";

// Configuration
const CONFIG = {
	MAX_CONTACTS: 1000,
	DEFAULT_LIMIT: 100,
	TIMEOUT_MS: 10000,
};

export type ContactSummary = {
	id: string;
	firstName: string;
	lastName: string;
	phones: string[];
};

export type ContactDetails = {
	id: string;
	firstName: string;
	lastName: string;
	nickname: string;
	organization: string;
	jobTitle: string;
	phones: { label: string; value: string }[];
	emails: { label: string; value: string }[];
	addresses: { label: string; street: string; city: string; state: string; zip: string; country: string }[];
	birthday: string;
	note: string;
};

async function checkContactsAccess(): Promise<boolean> {
	try {
		// Simple test to check Contacts access
		const script = `
tell application "Contacts"
    return name
end tell`;

		await runAppleScript(script);
		return true;
	} catch (error) {
		console.error(
			`Cannot access Contacts app: ${error instanceof Error ? error.message : String(error)}`,
		);
		return false;
	}
}

async function requestContactsAccess(): Promise<{ hasAccess: boolean; message: string }> {
	try {
		// First check if we already have access
		const hasAccess = await checkContactsAccess();
		if (hasAccess) {
			return {
				hasAccess: true,
				message: "Contacts access is already granted."
			};
		}

		// If no access, provide clear instructions
		return {
			hasAccess: false,
			message: "Contacts access is required but not granted. Please:\n1. Open System Settings > Privacy & Security > Automation\n2. Find your terminal/app in the list and enable 'Contacts'\n3. Alternatively, open System Settings > Privacy & Security > Contacts\n4. Add your terminal/app to the allowed applications\n5. Restart your terminal and try again"
		};
	} catch (error) {
		return {
			hasAccess: false,
			message: `Error checking Contacts access: ${error instanceof Error ? error.message : String(error)}`
		};
	}
}

async function listContacts(limit: number = CONFIG.DEFAULT_LIMIT): Promise<
	OperationResult<ContactSummary[]>
> {
	try {
		const accessResult = await requestContactsAccess();
		if (!accessResult.hasAccess) {
			return {
				success: false,
				message: accessResult.message,
			};
		}

		const maxContacts = Math.min(limit, CONFIG.MAX_CONTACTS);

		const script = `
tell application "Contacts"
    set resultText to ""
    set contactCount to 0
    set allPeople to people

    repeat with i from 1 to (count of allPeople)
        if contactCount >= ${maxContacts} then exit repeat

        try
            set currentPerson to item i of allPeople
            set personId to id of currentPerson
            set personFirstName to ""
            set personLastName to ""
            set personPhones to ""

            try
                set personFirstName to first name of currentPerson
            end try
            try
                set personLastName to last name of currentPerson
            end try

            try
                set phonesList to phones of currentPerson
                set phoneItems to {}
                repeat with phoneItem in phonesList
                    try
                        set phoneValue to value of phoneItem
                        if phoneValue is not "" then
                            set phoneItems to phoneItems & {phoneValue}
                        end if
                    end try
                end repeat
                repeat with j from 1 to count of phoneItems
                    if j > 1 then set personPhones to personPhones & "|||"
                    set personPhones to personPhones & (item j of phoneItems)
                end repeat
            end try

            if contactCount > 0 then
                set resultText to resultText & "%%%"
            end if
            set resultText to resultText & personId & ":::" & personFirstName & ":::" & personLastName & ":::" & personPhones
            set contactCount to contactCount + 1
        end try
    end repeat

    return resultText
end tell`;

		const result = (await runAppleScript(script)) as string;
		
		if (!result || result.trim() === "") {
			return { success: true, data: [] };
		}

		const cleanValue = (val: string | undefined) => {
			if (!val || val === "missing value") return "";
			return val;
		};

		const contacts: ContactSummary[] = result.split("%%%").map((line: string) => {
			const [id, firstName, lastName, phonesStr] = line.split(":::");
			return {
				id: cleanValue(id),
				firstName: cleanValue(firstName),
				lastName: cleanValue(lastName),
				phones: phonesStr ? phonesStr.split("|||").filter(Boolean) : [],
			};
		});

		return {
			success: true,
			data: contacts,
		};
	} catch (error) {
		console.error(
			`Error listing contacts: ${error instanceof Error ? error.message : String(error)}`,
		);
		return {
			success: false,
			message: `Error listing contacts: ${error instanceof Error ? error.message : String(error)}`,
		};
	}
}

async function searchContacts(name: string, limit: number = CONFIG.DEFAULT_LIMIT): Promise<
	OperationResult<ContactSummary[]>
> {
	try {
		const accessResult = await requestContactsAccess();
		if (!accessResult.hasAccess) {
			return {
				success: false,
				message: accessResult.message,
			};
		}

		if (!name || name.trim() === "") {
			return {
				success: true,
				data: [],
			};
		}

		const searchName = name.toLowerCase().trim();
		const escapedSearchName = escapeAppleScriptString(searchName);
		const maxContacts = Math.min(limit, CONFIG.MAX_CONTACTS);

		const script = `
tell application "Contacts"
    set resultText to ""
    set searchText to "${escapedSearchName}"
    set allPeople to people
    set matchCount to 0

    repeat with i from 1 to (count of allPeople)
        if matchCount >= ${maxContacts} then exit repeat

        try
            set currentPerson to item i of allPeople
            set personName to name of currentPerson
            set lowerPersonName to (do shell script "echo " & quoted form of personName & " | tr '[:upper:]' '[:lower:]'")

            if lowerPersonName contains searchText or searchText contains lowerPersonName then
                set personId to id of currentPerson
                set personFirstName to ""
                set personLastName to ""
                set personPhones to ""

                try
                    set personFirstName to first name of currentPerson
                end try
                try
                    set personLastName to last name of currentPerson
                end try

                try
                    set phonesList to phones of currentPerson
                    set phoneItems to {}
                    repeat with phoneItem in phonesList
                        try
                            set phoneValue to value of phoneItem
                            if phoneValue is not "" then
                                set phoneItems to phoneItems & {phoneValue}
                            end if
                        end try
                    end repeat
                    repeat with j from 1 to count of phoneItems
                        if j > 1 then set personPhones to personPhones & "|||"
                        set personPhones to personPhones & (item j of phoneItems)
                    end repeat
                end try

                if matchCount > 0 then
                    set resultText to resultText & "%%%"
                end if
                set resultText to resultText & personId & ":::" & personFirstName & ":::" & personLastName & ":::" & personPhones
                set matchCount to matchCount + 1
            end if
        end try
    end repeat

    return resultText
end tell`;

		const result = (await runAppleScript(script)) as string;
		
		if (!result || result.trim() === "") {
			return { success: true, data: [] };
		}

		const cleanValue = (val: string | undefined) => {
			if (!val || val === "missing value") return "";
			return val;
		};

		const contacts: ContactSummary[] = result.split("%%%").map((line: string) => {
			const [id, firstName, lastName, phonesStr] = line.split(":::");
			return {
				id: cleanValue(id),
				firstName: cleanValue(firstName),
				lastName: cleanValue(lastName),
				phones: phonesStr ? phonesStr.split("|||").filter(Boolean) : [],
			};
		});

		return {
			success: true,
			data: contacts,
		};
	} catch (error) {
		console.error(
			`Error searching contacts: ${error instanceof Error ? error.message : String(error)}`,
		);
		return {
			success: false,
			message: `Error searching contacts: ${error instanceof Error ? error.message : String(error)}`,
		};
	}
}

async function getContactDetails(contactId: string): Promise<
	OperationResult<ContactDetails>
> {
	try {
		const accessResult = await requestContactsAccess();
		if (!accessResult.hasAccess) {
			return {
				success: false,
				message: accessResult.message,
			};
		}

		if (!contactId || contactId.trim() === "") {
			return {
				success: false,
				message: "Contact ID is required",
			};
		}

		const escapedContactId = escapeAppleScriptString(contactId);

		const script = `
tell application "Contacts"
    try
        set thePerson to first person whose id is "${escapedContactId}"
        
        set personFirstName to ""
        set personLastName to ""
        set personNickname to ""
        set personOrg to ""
        set personJobTitle to ""
        set personBirthday to ""
        set personNote to ""
        
        try
            set personFirstName to first name of thePerson
        end try
        try
            set personLastName to last name of thePerson
        end try
        try
            set personNickname to nickname of thePerson
        end try
        try
            set personOrg to organization of thePerson
        end try
        try
            set personJobTitle to job title of thePerson
        end try
        try
            set bday to birth date of thePerson
            set personBirthday to (bday as string)
        end try
        try
            set personNote to note of thePerson
        end try

        set phonesStr to ""
        try
            set phonesList to phones of thePerson
            set phoneCount to 0
            repeat with phoneItem in phonesList
                set phoneLabel to label of phoneItem
                set phoneValue to value of phoneItem
                if phoneCount > 0 then set phonesStr to phonesStr & "|||"
                set phonesStr to phonesStr & phoneLabel & ":::" & phoneValue
                set phoneCount to phoneCount + 1
            end repeat
        end try

        set emailsStr to ""
        try
            set emailsList to emails of thePerson
            set emailCount to 0
            repeat with emailItem in emailsList
                set emailLabel to label of emailItem
                set emailValue to value of emailItem
                if emailCount > 0 then set emailsStr to emailsStr & "|||"
                set emailsStr to emailsStr & emailLabel & ":::" & emailValue
                set emailCount to emailCount + 1
            end repeat
        end try

        set addressesStr to ""
        try
            set addrList to addresses of thePerson
            set addrCount to 0
            repeat with addrItem in addrList
                set addrLabel to label of addrItem
                set addrStreet to ""
                set addrCity to ""
                set addrState to ""
                set addrZip to ""
                set addrCountry to ""
                try
                    set addrStreet to street of addrItem
                end try
                try
                    set addrCity to city of addrItem
                end try
                try
                    set addrState to state of addrItem
                end try
                try
                    set addrZip to zip of addrItem
                end try
                try
                    set addrCountry to country of addrItem
                end try
                if addrCount > 0 then set addressesStr to addressesStr & "|||"
                set addressesStr to addressesStr & addrLabel & ":::" & addrStreet & ":::" & addrCity & ":::" & addrState & ":::" & addrZip & ":::" & addrCountry
                set addrCount to addrCount + 1
            end repeat
        end try

        set resultStr to personFirstName & "%%%" & personLastName & "%%%" & personNickname & "%%%" & personOrg & "%%%" & personJobTitle & "%%%" & personBirthday & "%%%" & personNote & "%%%" & phonesStr & "%%%" & emailsStr & "%%%" & addressesStr
        return resultStr
    on error errMsg
        error "Contact not found: " & errMsg
    end try
end tell`;

		const result = (await runAppleScript(script)) as string;
		
		const cleanValue = (val: string | undefined) => {
			if (!val || val === "missing value") return "";
			return val;
		};

		const cleanLabel = (label: string | undefined) => {
			if (!label) return "";
			return label.replace(/_\$!<|>!\$_/g, "");
		};
		
		const parts = result.split("%%%");
		const [firstName, lastName, nickname, organization, jobTitle, birthday, note, phonesStr, emailsStr, addressesStr] = parts;

		const phones = phonesStr ? phonesStr.split("|||").filter(Boolean).map((p: string) => {
			const [label, value] = p.split(":::");
			return { label: cleanLabel(label), value: cleanValue(value) };
		}) : [];

		const emails = emailsStr ? emailsStr.split("|||").filter(Boolean).map((e: string) => {
			const [label, value] = e.split(":::");
			return { label: cleanLabel(label), value: cleanValue(value) };
		}) : [];

		const addresses = addressesStr ? addressesStr.split("|||").filter(Boolean).map((a: string) => {
			const [label, street, city, state, zip, country] = a.split(":::");
			return {
				label: cleanLabel(label),
				street: cleanValue(street),
				city: cleanValue(city),
				state: cleanValue(state),
				zip: cleanValue(zip),
				country: cleanValue(country),
			};
		}) : [];

		const contact: ContactDetails = {
			id: contactId,
			firstName: cleanValue(firstName),
			lastName: cleanValue(lastName),
			nickname: cleanValue(nickname),
			organization: cleanValue(organization),
			jobTitle: cleanValue(jobTitle),
			birthday: cleanValue(birthday),
			note: cleanValue(note),
			phones,
			emails,
			addresses,
		};

		return {
			success: true,
			data: contact,
		};
	} catch (error) {
		console.error(
			`Error getting contact details: ${error instanceof Error ? error.message : String(error)}`,
		);
		return {
			success: false,
			message: `Error getting contact details: ${error instanceof Error ? error.message : String(error)}`,
		};
	}
}

async function getAllNumbers(): Promise<
	OperationResult<{ [key: string]: string[] }>
> {
	try {
		const accessResult = await requestContactsAccess();
		if (!accessResult.hasAccess) {
			return {
				success: false,
				message: accessResult.message,
			};
		}

		const script = `
tell application "Contacts"
    set contactList to {}
    set contactCount to 0

    -- Get a limited number of people to avoid performance issues
    set allPeople to people

    repeat with i from 1 to (count of allPeople)
        if contactCount >= ${CONFIG.MAX_CONTACTS} then exit repeat

        try
            set currentPerson to item i of allPeople
            set personName to name of currentPerson
            set personPhones to {}

            try
                set phonesList to phones of currentPerson
                repeat with phoneItem in phonesList
                    try
                        set phoneValue to value of phoneItem
                        if phoneValue is not "" then
                            set personPhones to personPhones & {phoneValue}
                        end if
                    on error
                        -- Skip problematic phone entries
                    end try
                end repeat
            on error
                -- Skip if no phones or phones can't be accessed
            end try

            -- Only add contact if they have phones
            if (count of personPhones) > 0 then
                set contactInfo to {name:personName, phones:personPhones}
                set contactList to contactList & {contactInfo}
                set contactCount to contactCount + 1
            end if
        on error
            -- Skip problematic contacts
        end try
    end repeat

    return contactList
end tell`;

		const result = (await runAppleScript(script)) as any;

		// Convert AppleScript result to our format
		const resultArray = Array.isArray(result) ? result : result ? [result] : [];
		const phoneNumbers: { [key: string]: string[] } = {};

		for (const contact of resultArray) {
			if (contact && contact.name && contact.phones) {
				phoneNumbers[contact.name] = Array.isArray(contact.phones)
					? contact.phones
					: [contact.phones];
			}
		}

		return {
			success: true,
			data: phoneNumbers,
		};
	} catch (error) {
		console.error(
			`Error getting all contacts: ${error instanceof Error ? error.message : String(error)}`,
		);
		return {
			success: false,
			message: `Error getting all contacts: ${error instanceof Error ? error.message : String(error)}`,
		};
	}
}

async function findNumber(name: string): Promise<OperationResult<string[]>> {
	try {
		const accessResult = await requestContactsAccess();
		if (!accessResult.hasAccess) {
			return {
				success: false,
				message: accessResult.message,
			};
		}

		if (!name || name.trim() === "") {
			return {
				success: true,
				data: [],
			};
		}

		const searchName = name.toLowerCase().trim();
		const escapedSearchName = escapeAppleScriptString(searchName);

		// First try exact and partial matching with AppleScript
		const script = `
tell application "Contacts"
    set matchedPhones to {}
    set searchText to "${escapedSearchName}"

    -- Get a limited number of people to search through
    set allPeople to people
    set foundExact to false
    set partialMatches to {}

    repeat with i from 1 to (count of allPeople)
        if i > ${CONFIG.MAX_CONTACTS} then exit repeat

        try
            set currentPerson to item i of allPeople
            set personName to name of currentPerson
            set lowerPersonName to (do shell script "echo " & quoted form of personName & " | tr '[:upper:]' '[:lower:]'")

            -- Check for exact match first (highest priority)
            if lowerPersonName is searchText then
                try
                    set phonesList to phones of currentPerson
                    repeat with phoneItem in phonesList
                        try
                            set phoneValue to value of phoneItem
                            if phoneValue is not "" then
                                set matchedPhones to matchedPhones & {phoneValue}
                                set foundExact to true
                            end if
                        on error
                            -- Skip problematic phone entries
                        end try
                    end repeat
                    if foundExact then exit repeat
                on error
                    -- Skip if no phones
                end try
            -- Check if search term is contained in name (partial match)
            else if lowerPersonName contains searchText or searchText contains lowerPersonName then
                try
                    set phonesList to phones of currentPerson
                    repeat with phoneItem in phonesList
                        try
                            set phoneValue to value of phoneItem
                            if phoneValue is not "" then
                                set partialMatches to partialMatches & {phoneValue}
                            end if
                        on error
                            -- Skip problematic phone entries
                        end try
                    end repeat
                on error
                    -- Skip if no phones
                end try
            end if
        on error
            -- Skip problematic contacts
        end try
    end repeat

    -- Return exact matches if found, otherwise partial matches
    if foundExact then
        return matchedPhones
    else
        return partialMatches
    end if
end tell`;

		const result = (await runAppleScript(script)) as any;
		const resultArray = Array.isArray(result) ? result : result ? [result] : [];

		// If no matches found with AppleScript, try comprehensive fuzzy matching
		if (resultArray.length === 0) {
			console.error(
				`No AppleScript matches for "${name}", trying comprehensive search...`,
			);
			const allNumbersResult = await getAllNumbers();
			if (!allNumbersResult.success || !allNumbersResult.data) {
				return {
					success: false,
					message:
						allNumbersResult.message || "Failed to get contacts for search",
				};
			}
			const allNumbers = allNumbersResult.data;

			// Helper function to clean name for better matching (remove emojis, extra chars)
			const cleanName = (n: string) => {
				return (
					n
						.toLowerCase()
						// Remove emojis and special characters
						.replace(
							/[\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]/gu,
							"",
						)
						// Remove hearts and other symbols
						.replace(/[♥️❤️💙💚💛💜🧡🖤🤍🤎]/g, "")
						// Remove extra whitespace
						.replace(/\s+/g, " ")
						.trim()
				);
			};

			// Try multiple fuzzy matching strategies
			const strategies = [
				// Exact match (case insensitive)
				(personName: string) => cleanName(personName) === searchName,
				// Exact match with cleaned name vs cleaned search
				(personName: string) => {
					const cleanedPerson = cleanName(personName);
					const cleanedSearch = cleanName(name);
					return cleanedPerson === cleanedSearch;
				},
				// Starts with search term (cleaned)
				(personName: string) => cleanName(personName).startsWith(searchName),
				// Contains search term (cleaned)
				(personName: string) => cleanName(personName).includes(searchName),
				// Search term contains person name (for nicknames, cleaned)
				(personName: string) => searchName.includes(cleanName(personName)),
				// First name match (handle variations)
				(personName: string) => {
					const cleanedN = cleanName(personName);
					const firstWord = cleanedN.split(" ")[0];
					return (
						firstWord === searchName ||
						firstWord.startsWith(searchName) ||
						searchName.startsWith(firstWord) ||
						// Handle repeated)
						firstWord.replace(/(.)\1+/g, "$1") === searchName ||
						searchName.replace(/(.)\1+/g, "$1") === firstWord
					);
				},
				// Last name match
				(personName: string) => {
					const cleanedN = cleanName(personName);
					const nameParts = cleanedN.split(" ");
					const lastName = nameParts[nameParts.length - 1];
					return lastName === searchName || lastName.startsWith(searchName);
				},
				// Substring match in any word
				(personName: string) => {
					const cleanedN = cleanName(personName);
					const words = cleanedN.split(" ");
					return words.some(
						(word) =>
							word.includes(searchName) ||
							searchName.includes(word) ||
							word.replace(/(.)\1+/g, "$1") === searchName,
					);
				},
			];

			// Try each strategy until we find matches
			for (const strategy of strategies) {
				const matches = Object.keys(allNumbers).filter(strategy);
				if (matches.length > 0) {
					console.error(
						`Found ${matches.length} matches using fuzzy strategy for "${name}": ${matches.join(", ")}`,
					);
					// Return numbers from the first match for consistency
					return {
						success: true,
						data: allNumbers[matches[0]] || [],
					};
				}
			}
		}

		return {
			success: true,
			data: resultArray.filter(
				(phone: string) => phone && phone.trim() !== "",
			),
		};
	} catch (error) {
		console.error(
			`Error finding contact: ${error instanceof Error ? error.message : String(error)}`,
		);
		// Final fallback - try simple fuzzy matching
		try {
			const allNumbersResult = await getAllNumbers();
			if (allNumbersResult.success && allNumbersResult.data) {
				const allNumbers = allNumbersResult.data;
				const fallbackSearchName = name.toLowerCase().trim();
				const closestMatch = Object.keys(allNumbers).find(
					(personName) =>
						personName.toLowerCase().includes(fallbackSearchName) ||
						fallbackSearchName.includes(personName.toLowerCase()),
				);
				if (closestMatch) {
					console.error(
						`Fallback found match for "${name}": ${closestMatch}`,
					);
					return {
						success: true,
						data: allNumbers[closestMatch],
					};
				}
			}
		} catch (fallbackError) {
			console.error(`Fallback search also failed: ${fallbackError}`);
		}
		return {
			success: false,
			message: `Error finding contact: ${error instanceof Error ? error.message : String(error)}`,
		};
	}
}

async function findContactByPhone(
	phoneNumber: string,
): Promise<OperationResult<string | null>> {
	try {
		const accessResult = await requestContactsAccess();
		if (!accessResult.hasAccess) {
			return {
				success: false,
				message: accessResult.message,
			};
		}

		if (!phoneNumber || phoneNumber.trim() === "") {
			return {
				success: true,
				data: null,
			};
		}

		// Normalize the phone number for comparison
		const searchNumber = phoneNumber.replace(/[^0-9+]/g, "");
		const escapedSearchNumber = escapeAppleScriptString(searchNumber);

		const script = `
tell application "Contacts"
    set foundName to ""
    set searchPhone to "${escapedSearchNumber}"

    -- Get a limited number of people to search through
    set allPeople to people

    repeat with i from 1 to (count of allPeople)
        if i > ${CONFIG.MAX_CONTACTS} then exit repeat
        if foundName is not "" then exit repeat

        try
            set currentPerson to item i of allPeople

            try
                set phonesList to phones of currentPerson
                repeat with phoneItem in phonesList
                    try
                        set phoneValue to value of phoneItem
                        -- Normalize phone value for comparison
                        set normalizedPhone to phoneValue

                        -- Simple phone matching
                        if normalizedPhone contains searchPhone or searchPhone contains normalizedPhone then
                            set foundName to name of currentPerson
                            exit repeat
                        end if
                    on error
                        -- Skip problematic phone entries
                    end try
                end repeat
            on error
                -- Skip if no phones
            end try
        on error
            -- Skip problematic contacts
        end try
    end repeat

    return foundName
end tell`;

		const result = (await runAppleScript(script)) as string;

		if (result && result.trim() !== "") {
			return {
				success: true,
				data: result,
			};
		}

		// Fallback to more comprehensive search using getAllNumbers
		const allContactsResult = await getAllNumbers();
		if (!allContactsResult.success || !allContactsResult.data) {
			return {
				success: true,
				data: null,
			};
		}
		const allContacts = allContactsResult.data;

		for (const [contactName, numbers] of Object.entries(allContacts)) {
			const normalizedNumbers = numbers.map((num: string) =>
				num.replace(/[^0-9+]/g, ""),
			);
			if (
				normalizedNumbers.some(
					(num: string) =>
						num === searchNumber ||
						num === `+${searchNumber}` ||
						num === `+1${searchNumber}` ||
						`+1${num}` === searchNumber ||
						searchNumber.includes(num) ||
						num.includes(searchNumber),
				)
			) {
				return {
					success: true,
					data: contactName,
				};
			}
		}

		return {
			success: true,
			data: null,
		};
	} catch (error) {
		console.error(
			`Error finding contact by phone: ${error instanceof Error ? error.message : String(error)}`,
		);
		return {
			success: false,
			message: `Error finding contact by phone: ${error instanceof Error ? error.message : String(error)}`,
		};
	}
}

export default { 
	listContacts, 
	searchContacts, 
	getContactDetails,
	getAllNumbers, 
	findNumber, 
	findContactByPhone, 
	requestContactsAccess 
};
