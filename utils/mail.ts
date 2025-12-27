import { runAppleScript } from "run-applescript";

const CONFIG = {
	MAX_EMAILS: 50,
	MAX_CONTENT_PREVIEW: 200,
	MAX_CHUNK_SIZE: 30000,
	TIMEOUT_MS: 10000,
};

interface MailAccount {
	id: string;
	name: string;
	email: string;
	type: "icloud" | "gmail" | "exchange" | "imap" | "pop" | "other";
	enabled: boolean;
}

interface Mailbox {
	name: string;
	accountName: string;
	accountId: string;
	unreadCount: number;
	messageCount: number;
	path: string;
}

interface EmailMessage {
	id: string;
	subject: string;
	sender: string;
	senderAddress: string;
	recipients: string[];
	dateSent: string;
	dateReceived: string;
	content: string;
	isRead: boolean;
	mailbox: string;
	accountName: string;
}

interface MailSearchOptions {
	account?: string;
	mailbox?: string;
	limit?: number;
	searchIn?: ("subject" | "sender" | "content")[];
}

interface SendMailOptions {
	to: string;
	subject: string;
	body: string;
	cc?: string;
	bcc?: string;
	fromAccount?: string;
}

interface GetMessageOptions {
	messageId: string;
	offset?: number;
	limit?: number;
}

interface MessageContent {
	id: string;
	subject: string;
	sender: string;
	recipients: string[];
	dateSent: string;
	dateReceived: string;
	content: string;
	contentLength: number;
	offset: number;
	hasMore: boolean;
	isRead: boolean;
	mailbox: string;
	accountName: string;
}

interface SearchContentOptions {
	messageId: string;
	pattern: string;
	contextLines?: number;
}

const APPLESCRIPT_JSON_HELPERS = `
on escapeJSON(theText)
    if theText is missing value then return ""
    try
        set theText to theText as text
    on error
        return ""
    end try
    set resultText to ""
    repeat with i from 1 to length of theText
        set c to character i of theText
        set cCode to id of c
        if c is "\\"" then
            set resultText to resultText & "\\\\\\"" 
        else if c is "\\\\" then
            set resultText to resultText & "\\\\\\\\"
        else if cCode is 10 then
            set resultText to resultText & "\\\\n"
        else if cCode is 13 then
            set resultText to resultText & "\\\\r"
        else if cCode is 9 then
            set resultText to resultText & "\\\\t"
        else if cCode < 32 then
            -- Skip control characters
        else if cCode > 65535 then
            -- Skip characters outside BMP (surrogate pairs cause issues)
        else if cCode = 65532 then
            -- Skip object replacement character (U+FFFC)
        else if cCode > 127 then
            -- For non-ASCII, just include the character directly
            -- AppleScript handles UTF-8 fine, JSON parsers accept it
            set resultText to resultText & c
        else
            set resultText to resultText & c
        end if
    end repeat
    return resultText
end escapeJSON
`;

function safeParseJSON<T>(jsonString: string, fallback: T): T {
	try {
		return JSON.parse(jsonString) as T;
	} catch (error) {
		try {
			const sanitized = jsonString
				.replace(/[\x00-\x1F\x7F]/g, (char) => {
					if (char === '\n') return '\\n';
					if (char === '\r') return '\\r';
					if (char === '\t') return '\\t';
					return '';
				})
				.replace(/[\uFFF0-\uFFFF]/g, '');
			return JSON.parse(sanitized) as T;
		} catch (secondError) {
			console.error("Failed to parse JSON from AppleScript:", error);
			console.error("Raw output:", jsonString.substring(0, 500));
			return fallback;
		}
	}
}

function escapeAppleScriptString(str: string): string {
	if (!str) return "";
	return str.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function mapAccountType(asType: string): MailAccount["type"] {
	const type = asType.toLowerCase();
	if (type.includes("icloud")) return "icloud";
	if (type.includes("google") || type.includes("gmail")) return "gmail";
	if (type.includes("exchange")) return "exchange";
	if (type.includes("imap")) return "imap";
	if (type.includes("pop")) return "pop";
	return "other";
}

async function checkMailAccess(): Promise<boolean> {
	try {
		const script = `
tell application "Mail"
    return name
end tell`;
		await runAppleScript(script);
		return true;
	} catch (error) {
		console.error(
			`Cannot access Mail app: ${error instanceof Error ? error.message : String(error)}`,
		);
		return false;
	}
}

async function requestMailAccess(): Promise<{ hasAccess: boolean; message: string }> {
	try {
		const hasAccess = await checkMailAccess();
		if (hasAccess) {
			return {
				hasAccess: true,
				message: "Mail access is already granted."
			};
		}

		return {
			hasAccess: false,
			message: "Mail access is required but not granted. Please:\n1. Open System Settings > Privacy & Security > Automation\n2. Find your terminal/app in the list and enable 'Mail'\n3. Make sure Mail app is running and configured with at least one account\n4. Restart your terminal and try again"
		};
	} catch (error) {
		return {
			hasAccess: false,
			message: `Error checking Mail access: ${error instanceof Error ? error.message : String(error)}`
		};
	}
}

async function getAccounts(): Promise<MailAccount[]> {
	const accessResult = await requestMailAccess();
	if (!accessResult.hasAccess) {
		throw new Error(accessResult.message);
	}

	const script = `
${APPLESCRIPT_JSON_HELPERS}

tell application "Mail"
    set jsonResult to "["
    set isFirst to true
    
    repeat with acct in accounts
        try
            if not isFirst then set jsonResult to jsonResult & ","
            
            set acctId to id of acct as text
            set acctName to my escapeJSON(name of acct)
            set acctEmails to email addresses of acct
            set acctEmail to ""
            if (count of acctEmails) > 0 then
                set acctEmail to my escapeJSON(item 1 of acctEmails)
            end if
            set acctType to account type of acct as text
            set acctEnabled to enabled of acct
            
            set jsonResult to jsonResult & "{"
            set jsonResult to jsonResult & "\\"id\\":\\"" & acctId & "\\","
            set jsonResult to jsonResult & "\\"name\\":\\"" & acctName & "\\","
            set jsonResult to jsonResult & "\\"email\\":\\"" & acctEmail & "\\","
            set jsonResult to jsonResult & "\\"type\\":\\"" & acctType & "\\","
            set jsonResult to jsonResult & "\\"enabled\\":" & acctEnabled
            set jsonResult to jsonResult & "}"
            
            set isFirst to false
        on error errMsg
            log "Error processing account: " & errMsg
        end try
    end repeat
    
    set jsonResult to jsonResult & "]"
    return jsonResult
end tell`;

	const result = await runAppleScript(script);
	const accounts = safeParseJSON<Array<Omit<MailAccount, "type"> & { type: string }>>(result, []);
	
	return accounts.map(acct => ({
		...acct,
		type: mapAccountType(acct.type)
	}));
}

async function getMailboxes(): Promise<Mailbox[]> {
	const accessResult = await requestMailAccess();
	if (!accessResult.hasAccess) {
		throw new Error(accessResult.message);
	}

	const script = `
${APPLESCRIPT_JSON_HELPERS}

tell application "Mail"
    set jsonResult to "["
    set isFirst to true
    
    repeat with acct in accounts
        set acctName to name of acct
        set acctId to id of acct as text
        
        repeat with mb in mailboxes of acct
            try
                if not isFirst then set jsonResult to jsonResult & ","
                
                set mbName to my escapeJSON(name of mb)
                set mbUnread to unread count of mb
                set mbCount to 0
                try
                    set mbCount to count of messages of mb
                on error
                    set mbCount to 0
                end try
                
                set jsonResult to jsonResult & "{"
                set jsonResult to jsonResult & "\\"name\\":\\"" & mbName & "\\","
                set jsonResult to jsonResult & "\\"accountName\\":\\"" & my escapeJSON(acctName) & "\\","
                set jsonResult to jsonResult & "\\"accountId\\":\\"" & acctId & "\\","
                set jsonResult to jsonResult & "\\"unreadCount\\":" & mbUnread & ","
                set jsonResult to jsonResult & "\\"messageCount\\":" & mbCount & ","
                set jsonResult to jsonResult & "\\"path\\":\\"" & mbName & "\\""
                set jsonResult to jsonResult & "}"
                
                set isFirst to false
            on error errMsg
                log "Error processing mailbox: " & errMsg
            end try
        end repeat
    end repeat
    
    set jsonResult to jsonResult & "]"
    return jsonResult
end tell`;

	const result = await runAppleScript(script);
	return safeParseJSON<Mailbox[]>(result, []);
}

async function getMailboxesForAccount(accountName: string): Promise<Mailbox[]> {
	const accessResult = await requestMailAccess();
	if (!accessResult.hasAccess) {
		throw new Error(accessResult.message);
	}

	if (!accountName || !accountName.trim()) {
		return [];
	}

	const script = `
${APPLESCRIPT_JSON_HELPERS}

tell application "Mail"
    set jsonResult to "["
    set isFirst to true
    
    try
        set targetAccount to first account whose name is "${escapeAppleScriptString(accountName)}"
        set acctId to id of targetAccount as text
        
        repeat with mb in mailboxes of targetAccount
            try
                if not isFirst then set jsonResult to jsonResult & ","
                
                set mbName to my escapeJSON(name of mb)
                set mbUnread to unread count of mb
                set mbCount to 0
                try
                    set mbCount to count of messages of mb
                on error
                    set mbCount to 0
                end try
                
                set jsonResult to jsonResult & "{"
                set jsonResult to jsonResult & "\\"name\\":\\"" & mbName & "\\","
                set jsonResult to jsonResult & "\\"accountName\\":\\"" & my escapeJSON("${escapeAppleScriptString(accountName)}") & "\\","
                set jsonResult to jsonResult & "\\"accountId\\":\\"" & acctId & "\\","
                set jsonResult to jsonResult & "\\"unreadCount\\":" & mbUnread & ","
                set jsonResult to jsonResult & "\\"messageCount\\":" & mbCount & ","
                set jsonResult to jsonResult & "\\"path\\":\\"" & mbName & "\\""
                set jsonResult to jsonResult & "}"
                
                set isFirst to false
            on error errMsg
                log "Error processing mailbox: " & errMsg
            end try
        end repeat
    on error errMsg
        log "Error finding account: " & errMsg
    end try
    
    set jsonResult to jsonResult & "]"
    return jsonResult
end tell`;

	const result = await runAppleScript(script);
	return safeParseJSON<Mailbox[]>(result, []);
}

async function getUnreadMails(options: MailSearchOptions = {}): Promise<EmailMessage[]> {
	const accessResult = await requestMailAccess();
	if (!accessResult.hasAccess) {
		throw new Error(accessResult.message);
	}

	const { account, mailbox, limit = 20 } = options;
	const maxEmails = Math.min(limit, CONFIG.MAX_EMAILS);

	const accountFilter = account
		? `set targetAccounts to {first account whose name is "${escapeAppleScriptString(account)}"}`
		: `set targetAccounts to every account`;

	const mailboxFilter = mailbox
		? `if name of mb is not "${escapeAppleScriptString(mailbox)}" then
                    set skipMailbox to true
                end if`
		: ``;

	const script = `
${APPLESCRIPT_JSON_HELPERS}

tell application "Mail"
    set jsonResult to "["
    set isFirst to true
    set emailCount to 0
    
    ${accountFilter}
    
    repeat with acct in targetAccounts
        if emailCount >= ${maxEmails} then exit repeat
        
        set acctName to name of acct
        
        repeat with mb in mailboxes of acct
            if emailCount >= ${maxEmails} then exit repeat
            
            set skipMailbox to false
            ${mailboxFilter}
            
            if not skipMailbox then
                try
                    set mbName to name of mb
                    set unreadMsgs to (messages of mb whose read status is false)
                    
                    repeat with msg in unreadMsgs
                        if emailCount >= ${maxEmails} then exit repeat
                        
                        try
                            set msgId to id of msg as text
                            set msgSubject to my escapeJSON(subject of msg)
                            set msgSender to my escapeJSON(sender of msg)
                            set msgDate to (date sent of msg) as text
                            set msgDateReceived to ""
                            try
                                set msgDateReceived to (date received of msg) as text
                            on error
                                set msgDateReceived to msgDate
                            end try
                            
                            set msgContent to ""
                            try
                                set fullContent to content of msg
                                if fullContent is not missing value then
                                    if length of fullContent > ${CONFIG.MAX_CONTENT_PREVIEW} then
                                        set msgContent to my escapeJSON(text 1 thru ${CONFIG.MAX_CONTENT_PREVIEW} of fullContent)
                                    else
                                        set msgContent to my escapeJSON(fullContent)
                                    end if
                                end if
                            on error
                                set msgContent to "[Content not available]"
                            end try
                            
                            set emailJson to "{"
                            set emailJson to emailJson & "\\"id\\":\\"" & msgId & "\\","
                            set emailJson to emailJson & "\\"subject\\":\\"" & msgSubject & "\\","
                            set emailJson to emailJson & "\\"sender\\":\\"" & msgSender & "\\","
                            set emailJson to emailJson & "\\"senderAddress\\":\\"" & msgSender & "\\","
                            set emailJson to emailJson & "\\"recipients\\":[],"
                            set emailJson to emailJson & "\\"dateSent\\":\\"" & msgDate & "\\","
                            set emailJson to emailJson & "\\"dateReceived\\":\\"" & msgDateReceived & "\\","
                            set emailJson to emailJson & "\\"content\\":\\"" & msgContent & "\\","
                            set emailJson to emailJson & "\\"isRead\\":false,"
                            set emailJson to emailJson & "\\"mailbox\\":\\"" & my escapeJSON(mbName) & "\\","
                            set emailJson to emailJson & "\\"accountName\\":\\"" & my escapeJSON(acctName) & "\\""
                            set emailJson to emailJson & "}"
                            
                            if not isFirst then set jsonResult to jsonResult & ","
                            set jsonResult to jsonResult & emailJson
                            set isFirst to false
                            set emailCount to emailCount + 1
                        on error errMsg
                            log "Error processing message: " & errMsg
                        end try
                    end repeat
                on error errMsg
                    log "Error processing mailbox: " & errMsg
                end try
            end if
        end repeat
    end repeat
    
    set jsonResult to jsonResult & "]"
    return jsonResult
end tell`;

	const result = await runAppleScript(script);
	return safeParseJSON<EmailMessage[]>(result, []);
}

async function searchMails(
	searchTerm: string,
	options: MailSearchOptions = {}
): Promise<EmailMessage[]> {
	const accessResult = await requestMailAccess();
	if (!accessResult.hasAccess) {
		throw new Error(accessResult.message);
	}

	if (!searchTerm || searchTerm.trim() === "") {
		return [];
	}

	const { account, mailbox, limit = 20 } = options;
	const maxEmails = Math.min(limit, CONFIG.MAX_EMAILS);
	const cleanSearchTerm = escapeAppleScriptString(searchTerm.toLowerCase());

	const accountFilter = account
		? `set targetAccounts to {first account whose name is "${escapeAppleScriptString(account)}"}`
		: `set targetAccounts to every account`;

	const mailboxFilter = mailbox
		? `if name of mb is not "${escapeAppleScriptString(mailbox)}" then
                    set skipMailbox to true
                end if`
		: ``;



	const script = `
${APPLESCRIPT_JSON_HELPERS}

tell application "Mail"
    set jsonResult to "["
    set isFirst to true
    set emailCount to 0
    set searchTerm to "${cleanSearchTerm}"
    
    ${accountFilter}
    
    repeat with acct in targetAccounts
        if emailCount >= ${maxEmails} then exit repeat
        
        set acctName to name of acct
        
        repeat with mb in mailboxes of acct
            if emailCount >= ${maxEmails} then exit repeat
            
            set skipMailbox to false
            ${mailboxFilter}
            
            if not skipMailbox then
                try
                    set mbName to name of mb
                    set allMsgs to messages of mb
                    
                    repeat with msg in allMsgs
                        if emailCount >= ${maxEmails} then exit repeat
                        
                        try
                            set msgSubjectLower to ""
                            try
                                set msgSubjectLower to subject of msg as text
                            end try
                            
                            set msgSenderLower to ""
                            try
                                set msgSenderLower to sender of msg as text
                            end try
                            
                            set matchFound to false
                            if msgSubjectLower contains searchTerm then
                                set matchFound to true
                            else if msgSenderLower contains searchTerm then
                                set matchFound to true
                            end if
                            
                            if matchFound then
                                set msgId to id of msg as text
                                set msgSubject to my escapeJSON(subject of msg)
                                set msgSender to my escapeJSON(sender of msg)
                                set msgDate to (date sent of msg) as text
                                set msgRead to read status of msg
                                set msgDateReceived to ""
                                try
                                    set msgDateReceived to (date received of msg) as text
                                on error
                                    set msgDateReceived to msgDate
                                end try
                                
                                set msgContent to ""
                                try
                                    set fullContent to content of msg
                                    if fullContent is not missing value then
                                        if length of fullContent > ${CONFIG.MAX_CONTENT_PREVIEW} then
                                            set msgContent to my escapeJSON(text 1 thru ${CONFIG.MAX_CONTENT_PREVIEW} of fullContent)
                                        else
                                            set msgContent to my escapeJSON(fullContent)
                                        end if
                                    end if
                                on error
                                    set msgContent to "[Content not available]"
                                end try
                                
                                set emailJson to "{"
                                set emailJson to emailJson & "\\"id\\":\\"" & msgId & "\\","
                                set emailJson to emailJson & "\\"subject\\":\\"" & msgSubject & "\\","
                                set emailJson to emailJson & "\\"sender\\":\\"" & msgSender & "\\","
                                set emailJson to emailJson & "\\"senderAddress\\":\\"" & msgSender & "\\","
                                set emailJson to emailJson & "\\"recipients\\":[],"
                                set emailJson to emailJson & "\\"dateSent\\":\\"" & msgDate & "\\","
                                set emailJson to emailJson & "\\"dateReceived\\":\\"" & msgDateReceived & "\\","
                                set emailJson to emailJson & "\\"content\\":\\"" & msgContent & "\\","
                                set emailJson to emailJson & "\\"isRead\\":" & msgRead & ","
                                set emailJson to emailJson & "\\"mailbox\\":\\"" & my escapeJSON(mbName) & "\\","
                                set emailJson to emailJson & "\\"accountName\\":\\"" & my escapeJSON(acctName) & "\\""
                                set emailJson to emailJson & "}"
                                
                                if not isFirst then set jsonResult to jsonResult & ","
                                set jsonResult to jsonResult & emailJson
                                set isFirst to false
                                set emailCount to emailCount + 1
                            end if
                        on error errMsg
                            log "Error processing message: " & errMsg
                        end try
                    end repeat
                on error errMsg
                    log "Error processing mailbox: " & errMsg
                end try
            end if
        end repeat
    end repeat
    
    set jsonResult to jsonResult & "]"
    return jsonResult
end tell`;

	const result = await runAppleScript(script);
	return safeParseJSON<EmailMessage[]>(result, []);
}

async function getLatestMails(options: MailSearchOptions = {}): Promise<EmailMessage[]> {
	const accessResult = await requestMailAccess();
	if (!accessResult.hasAccess) {
		throw new Error(accessResult.message);
	}

	const { account, mailbox, limit = 10 } = options;
	const maxEmails = Math.min(limit, CONFIG.MAX_EMAILS);

	const accountFilter = account
		? `set targetAccounts to {first account whose name is "${escapeAppleScriptString(account)}"}`
		: `set targetAccounts to every account`;

	const mailboxFilter = mailbox
		? `if name of mb is not "${escapeAppleScriptString(mailbox)}" then
                    set skipMailbox to true
                end if`
		: ``;

	const script = `
${APPLESCRIPT_JSON_HELPERS}

tell application "Mail"
    set jsonResult to "["
    set isFirst to true
    set emailCount to 0
    
    ${accountFilter}
    
    repeat with acct in targetAccounts
        if emailCount >= ${maxEmails} then exit repeat
        
        set acctName to name of acct
        
        repeat with mb in mailboxes of acct
            if emailCount >= ${maxEmails} then exit repeat
            
            set skipMailbox to false
            ${mailboxFilter}
            
            if not skipMailbox then
                try
                    set mbName to name of mb
                    set allMsgs to messages of mb
                    set msgLimit to ${maxEmails} - emailCount
                    if (count of allMsgs) < msgLimit then
                        set msgLimit to count of allMsgs
                    end if
                    
                    repeat with i from 1 to msgLimit
                        try
                            set msg to item i of allMsgs
                            
                            set msgId to id of msg as text
                            set msgSubject to my escapeJSON(subject of msg)
                            set msgSender to my escapeJSON(sender of msg)
                            set msgDate to (date sent of msg) as text
                            set msgRead to read status of msg
                            set msgDateReceived to ""
                            try
                                set msgDateReceived to (date received of msg) as text
                            on error
                                set msgDateReceived to msgDate
                            end try
                            
                            set msgContent to ""
                            try
                                set fullContent to content of msg
                                if fullContent is not missing value then
                                    if length of fullContent > ${CONFIG.MAX_CONTENT_PREVIEW} then
                                        set msgContent to my escapeJSON(text 1 thru ${CONFIG.MAX_CONTENT_PREVIEW} of fullContent)
                                    else
                                        set msgContent to my escapeJSON(fullContent)
                                    end if
                                end if
                            on error
                                set msgContent to "[Content not available]"
                            end try
                            
                            set emailJson to "{"
                            set emailJson to emailJson & "\\"id\\":\\"" & msgId & "\\","
                            set emailJson to emailJson & "\\"subject\\":\\"" & msgSubject & "\\","
                            set emailJson to emailJson & "\\"sender\\":\\"" & msgSender & "\\","
                            set emailJson to emailJson & "\\"senderAddress\\":\\"" & msgSender & "\\","
                            set emailJson to emailJson & "\\"recipients\\":[],"
                            set emailJson to emailJson & "\\"dateSent\\":\\"" & msgDate & "\\","
                            set emailJson to emailJson & "\\"dateReceived\\":\\"" & msgDateReceived & "\\","
                            set emailJson to emailJson & "\\"content\\":\\"" & msgContent & "\\","
                            set emailJson to emailJson & "\\"isRead\\":" & msgRead & ","
                            set emailJson to emailJson & "\\"mailbox\\":\\"" & my escapeJSON(mbName) & "\\","
                            set emailJson to emailJson & "\\"accountName\\":\\"" & my escapeJSON(acctName) & "\\""
                            set emailJson to emailJson & "}"
                            
                            if not isFirst then set jsonResult to jsonResult & ","
                            set jsonResult to jsonResult & emailJson
                            set isFirst to false
                            set emailCount to emailCount + 1
                        on error errMsg
                            log "Error processing message: " & errMsg
                        end try
                    end repeat
                on error errMsg
                    log "Error processing mailbox: " & errMsg
                end try
            end if
        end repeat
    end repeat
    
    set jsonResult to jsonResult & "]"
    return jsonResult
end tell`;

	const result = await runAppleScript(script);
	return safeParseJSON<EmailMessage[]>(result, []);
}

async function sendMail(options: SendMailOptions): Promise<{ success: boolean; message: string }> {
	const accessResult = await requestMailAccess();
	if (!accessResult.hasAccess) {
		throw new Error(accessResult.message);
	}

	const { to, subject, body, cc, bcc, fromAccount } = options;

	if (!to?.trim()) {
		return { success: false, message: "Recipient address is required" };
	}
	if (!subject?.trim()) {
		return { success: false, message: "Subject is required" };
	}
	if (!body?.trim()) {
		return { success: false, message: "Email body is required" };
	}

	const tmpFile = `/tmp/email-body-${Date.now()}.txt`;
	const fs = require("fs");

	fs.writeFileSync(tmpFile, body.trim(), "utf8");

	const accountSelector = fromAccount
		? `set senderAccount to first account whose name is "${escapeAppleScriptString(fromAccount)}"
           set senderEmail to first item of email addresses of senderAccount`
		: `set senderAccount to first account
           set senderEmail to first item of email addresses of senderAccount`;

	const script = `
tell application "Mail"
    activate
    
    ${accountSelector}
    
    set emailBody to read file POSIX file "${tmpFile}" as «class utf8»
    
    set newMessage to make new outgoing message with properties {subject:"${escapeAppleScriptString(subject)}", content:emailBody, visible:true}
    
    tell newMessage
        set sender to senderEmail
        make new to recipient with properties {address:"${escapeAppleScriptString(to)}"}
        ${cc ? `make new cc recipient with properties {address:"${escapeAppleScriptString(cc)}"}` : ""}
        ${bcc ? `make new bcc recipient with properties {address:"${escapeAppleScriptString(bcc)}"}` : ""}
    end tell
    
    send newMessage
    return "SUCCESS"
end tell`;

	try {
		const result = await runAppleScript(script);
		
		try {
			fs.unlinkSync(tmpFile);
		} catch (e) {}

		if (result === "SUCCESS") {
			return { 
				success: true, 
				message: `Email sent to ${to}${fromAccount ? ` from account "${fromAccount}"` : ""}` 
			};
		}
		return { success: false, message: "Failed to send email" };
	} catch (error) {
		try {
			fs.unlinkSync(tmpFile);
		} catch (e) {}
		
		return { 
			success: false, 
			message: `Error: ${error instanceof Error ? error.message : String(error)}` 
		};
	}
}

async function getMessage(options: GetMessageOptions): Promise<MessageContent | null> {
	const accessResult = await requestMailAccess();
	if (!accessResult.hasAccess) {
		throw new Error(accessResult.message);
	}

	const { messageId, offset = 0, limit = CONFIG.MAX_CHUNK_SIZE } = options;
	const chunkSize = Math.min(limit, CONFIG.MAX_CHUNK_SIZE);

	if (!messageId) {
		return null;
	}

	const script = `
${APPLESCRIPT_JSON_HELPERS}

tell application "Mail"
    set targetMsg to missing value
    set mbName to ""
    set acctName to ""
    
    -- Search for message by ID across all accounts and mailboxes
    repeat with acct in accounts
        if targetMsg is not missing value then exit repeat
        repeat with mb in mailboxes of acct
            if targetMsg is not missing value then exit repeat
            try
                set foundMsgs to (messages of mb whose id is ${messageId})
                if (count of foundMsgs) > 0 then
                    set targetMsg to item 1 of foundMsgs
                    set mbName to name of mb
                    set acctName to name of acct
                    exit repeat
                end if
            end try
        end repeat
    end repeat
    
    if targetMsg is missing value then
        return "{\\"error\\":\\"Message not found\\"}"
    end if
    
    try
        set msgId to id of targetMsg as text
        set msgSubject to my escapeJSON(subject of targetMsg)
        set msgSender to my escapeJSON(sender of targetMsg)
        set msgDate to (date sent of targetMsg) as text
        set msgRead to read status of targetMsg
        set msgDateReceived to ""
        try
            set msgDateReceived to (date received of targetMsg) as text
        on error
            set msgDateReceived to msgDate
        end try
        
        set fullContent to ""
        set contentLen to 0
        try
            set fullContent to content of targetMsg
            if fullContent is not missing value then
                set contentLen to length of fullContent
            else
                set fullContent to ""
            end if
        on error
            set fullContent to "[Content not available]"
            set contentLen to length of fullContent
        end try
        
        set chunkContent to ""
        set hasMoreContent to false
        set startPos to ${offset} + 1
        set endPos to ${offset} + ${chunkSize}
        
        if startPos <= contentLen then
            if endPos > contentLen then
                set endPos to contentLen
            else
                set hasMoreContent to true
            end if
            set chunkContent to my escapeJSON(text startPos thru endPos of fullContent)
        end if
        
        set jsonResult to "{"
        set jsonResult to jsonResult & "\\"id\\":\\"" & msgId & "\\","
        set jsonResult to jsonResult & "\\"subject\\":\\"" & msgSubject & "\\","
        set jsonResult to jsonResult & "\\"sender\\":\\"" & msgSender & "\\","
        set jsonResult to jsonResult & "\\"recipients\\":[],"
        set jsonResult to jsonResult & "\\"dateSent\\":\\"" & msgDate & "\\","
        set jsonResult to jsonResult & "\\"dateReceived\\":\\"" & msgDateReceived & "\\","
        set jsonResult to jsonResult & "\\"content\\":\\"" & chunkContent & "\\","
        set jsonResult to jsonResult & "\\"contentLength\\":" & contentLen & ","
        set jsonResult to jsonResult & "\\"offset\\":" & ${offset} & ","
        set jsonResult to jsonResult & "\\"hasMore\\":" & hasMoreContent & ","
        set jsonResult to jsonResult & "\\"isRead\\":" & msgRead & ","
        set jsonResult to jsonResult & "\\"mailbox\\":\\"" & my escapeJSON(mbName) & "\\","
        set jsonResult to jsonResult & "\\"accountName\\":\\"" & my escapeJSON(acctName) & "\\""
        set jsonResult to jsonResult & "}"
        
        return jsonResult
    on error errMsg
        return "{\\"error\\":\\"" & errMsg & "\\"}"
    end try
end tell`;

	const result = await runAppleScript(script);
	const parsed = safeParseJSON<MessageContent & { error?: string }>(result, { error: "Failed to parse response" } as any);
	
	if (parsed.error) {
		return null;
	}
	
	return parsed as MessageContent;
}

async function searchMessageContent(options: SearchContentOptions): Promise<{ matches: Array<{ line: number; content: string; context: string }> }> {
	const accessResult = await requestMailAccess();
	if (!accessResult.hasAccess) {
		throw new Error(accessResult.message);
	}

	const { messageId, pattern, contextLines = 2 } = options;

	if (!messageId || !pattern) {
		return { matches: [] };
	}

	const script = `
tell application "Mail"
    set targetMsg to missing value
    
    -- Search for message by ID across all accounts and mailboxes
    repeat with acct in accounts
        if targetMsg is not missing value then exit repeat
        repeat with mb in mailboxes of acct
            if targetMsg is not missing value then exit repeat
            try
                set foundMsgs to (messages of mb whose id is ${messageId})
                if (count of foundMsgs) > 0 then
                    set targetMsg to item 1 of foundMsgs
                    exit repeat
                end if
            end try
        end repeat
    end repeat
    
    if targetMsg is missing value then
        return ""
    end if
    
    try
        set fullContent to content of targetMsg
        if fullContent is missing value then
            return ""
        end if
        return fullContent
    on error
        return ""
    end try
end tell`;

	const content = await runAppleScript(script);
	
	if (!content) {
		return { matches: [] };
	}

	const lines = content.split('\n');
	const matches: Array<{ line: number; content: string; context: string }> = [];
	const regex = new RegExp(pattern, 'gi');

	for (let i = 0; i < lines.length; i++) {
		if (regex.test(lines[i])) {
			const startLine = Math.max(0, i - contextLines);
			const endLine = Math.min(lines.length - 1, i + contextLines);
			const contextArr = lines.slice(startLine, endLine + 1);
			
			matches.push({
				line: i + 1,
				content: lines[i],
				context: contextArr.join('\n')
			});
		}
		regex.lastIndex = 0;
	}

	return { matches };
}

export default {
	getUnreadMails,
	searchMails,
	sendMail,
	getMailboxes,
	getAccounts,
	getMailboxesForAccount,
	getLatestMails,
	getMessage,
	searchMessageContent,
	requestMailAccess,
};

export type { MailAccount, Mailbox, EmailMessage, MailSearchOptions, SendMailOptions, GetMessageOptions, MessageContent, SearchContentOptions };
