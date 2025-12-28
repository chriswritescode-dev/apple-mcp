#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
	CallToolRequestSchema,
	ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import tools from "./tools";


// Safe mode implementation - lazy loading of modules
let useEagerLoading = true;
let loadingTimeout: ReturnType<typeof setTimeout> | null = null;
let safeModeFallback = false;

console.error("Starting apple-mcp server...");

// Placeholders for modules - will either be loaded eagerly or lazily
let contacts: typeof import("./utils/contacts").default | null = null;
let notes: typeof import("./utils/notes").default | null = null;
let message: typeof import("./utils/message").default | null = null;
let mail: typeof import("./utils/mail").default | null = null;
let reminders: typeof import("./utils/reminders").default | null = null;

let calendar: typeof import("./utils/calendar").default | null = null;
let maps: typeof import("./utils/maps").default | null = null;

// Type map for module names to their types
type ModuleMap = {
	contacts: typeof import("./utils/contacts").default;
	notes: typeof import("./utils/notes").default;
	message: typeof import("./utils/message").default;
	mail: typeof import("./utils/mail").default;
	reminders: typeof import("./utils/reminders").default;
	calendar: typeof import("./utils/calendar").default;
	maps: typeof import("./utils/maps").default;
};

// Helper function for lazy module loading
async function loadModule<
	T extends
		| "contacts"
		| "notes"
		| "message"
		| "mail"
		| "reminders"
		| "calendar"
		| "maps",
>(moduleName: T): Promise<ModuleMap[T]> {
	if (safeModeFallback) {
		console.error(`Loading ${moduleName} module on demand (safe mode)...`);
	}

	try {
		switch (moduleName) {
			case "contacts":
				if (!contacts) contacts = (await import("./utils/contacts")).default;
				return contacts as ModuleMap[T];
			case "notes":
				if (!notes) notes = (await import("./utils/notes")).default;
				return notes as ModuleMap[T];
			case "message":
				if (!message) message = (await import("./utils/message")).default;
				return message as ModuleMap[T];
			case "mail":
				if (!mail) mail = (await import("./utils/mail")).default;
				return mail as ModuleMap[T];
			case "reminders":
				if (!reminders) reminders = (await import("./utils/reminders")).default;
				return reminders as ModuleMap[T];
			case "calendar":
				if (!calendar) calendar = (await import("./utils/calendar")).default;
				return calendar as ModuleMap[T];
			case "maps":
				if (!maps) maps = (await import("./utils/maps")).default;
				return maps as ModuleMap[T];
			default:
				throw new Error(`Unknown module: ${moduleName}`);
		}
	} catch (e) {
		console.error(`Error loading module ${moduleName}:`, e);
		throw e;
	}
}

// Set a timeout to switch to safe mode if initialization takes too long
loadingTimeout = setTimeout(() => {
	console.error(
		"Loading timeout reached. Switching to safe mode (lazy loading...)",
	);
	useEagerLoading = false;
	safeModeFallback = true;

	// Clear the references to any modules that might be in a bad state
	contacts = null;
	notes = null;
	message = null;
	mail = null;
	reminders = null;
	calendar = null;

	// Proceed with server setup
	initServer();
}, 5000); // 5 second timeout

// Eager loading attempt
async function attemptEagerLoading() {
	try {
		console.error("Attempting to eagerly load modules...");

		// Try to import all modules
		contacts = (await import("./utils/contacts")).default;
		console.error("- Contacts module loaded successfully");

		notes = (await import("./utils/notes")).default;
		console.error("- Notes module loaded successfully");

		message = (await import("./utils/message")).default;
		console.error("- Message module loaded successfully");

		mail = (await import("./utils/mail")).default;
		console.error("- Mail module loaded successfully");

		reminders = (await import("./utils/reminders")).default;
		console.error("- Reminders module loaded successfully");


		calendar = (await import("./utils/calendar")).default;
		console.error("- Calendar module loaded successfully");

		maps = (await import("./utils/maps")).default;
		console.error("- Maps module loaded successfully");

		// If we get here, clear the timeout and proceed with eager loading
		if (loadingTimeout) {
			clearTimeout(loadingTimeout);
			loadingTimeout = null;
		}

		console.error("All modules loaded successfully, using eager loading mode");
		initServer();
	} catch (error) {
		console.error("Error during eager loading:", error);
		console.error("Switching to safe mode (lazy loading)...");

		// Clear any timeout if it exists
		if (loadingTimeout) {
			clearTimeout(loadingTimeout);
			loadingTimeout = null;
		}

		// Switch to safe mode
		useEagerLoading = false;
		safeModeFallback = true;

		// Clear the references to any modules that might be in a bad state
		contacts = null;
		notes = null;
		message = null;
		mail = null;
		reminders = null;
			calendar = null;
		maps = null;

		// Initialize the server in safe mode
		initServer();
	}
}

// Attempt eager loading first
attemptEagerLoading();

// Main server object
let server: Server;

// Initialize the server and set up handlers
function initServer() {
	console.error(
		`Initializing server in ${safeModeFallback ? "safe" : "standard"} mode...`,
	);

	server = new Server(
		{
			name: "Apple MCP tools",
			version: "1.0.0",
		},
		{
			capabilities: {
				tools: {},
			},
		},
	);

	server.setRequestHandler(ListToolsRequestSchema, async () => ({
		tools,
	}));

	server.setRequestHandler(CallToolRequestSchema, async (request) => {
		try {
			const { name, arguments: args } = request.params;

			if (!args) {
				throw new Error("No arguments provided");
			}

			switch (name) {
			case "contacts": {
				if (!isContactsArgs(args)) {
					throw new Error("Invalid arguments for contacts tool");
				}

				try {
					const contactsModule = await loadModule("contacts");
					const { operation } = args;

					switch (operation) {
						case "search": {
							if (!args.name) {
								throw new Error("Name is required for search operation");
							}
							const result = await contactsModule.searchContacts(args.name, args.limit);
							if (!result.success) {
								return {
									content: [{ type: "text", text: result.message || "Error searching contacts" }],
									isError: true,
								};
							}
							const contacts = result.data || [];
							
							if (contacts.length === 0) {
								return {
									content: [
										{
											type: "text",
											text: `No contacts found matching "${args.name}". Try a different name or use 'list' operation to see all contacts.`,
										},
									],
									isError: false,
								};
							}

							const formattedContacts = contacts.map((c) => {
								const name = [c.firstName, c.lastName].filter(Boolean).join(" ") || "(No name)";
								const phones = c.phones.length > 0 ? c.phones.join(", ") : "(No phone)";
								return `${name} | ${phones} | ID: ${c.id}`;
							});

							return {
								content: [
									{
										type: "text",
										text: `Found ${contacts.length} contact(s) matching "${args.name}":\n\n${formattedContacts.join("\n")}`,
									},
								],
								isError: false,
							};
						}

						case "list": {
							const result = await contactsModule.listContacts(args.limit);
							if (!result.success) {
								return {
									content: [{ type: "text", text: result.message || "Error listing contacts" }],
									isError: true,
								};
							}
							const contacts = result.data || [];

							if (contacts.length === 0) {
								return {
									content: [
										{
											type: "text",
											text: "No contacts found in the address book. Please make sure you have granted access to Contacts.",
										},
									],
									isError: false,
								};
							}

							const formattedContacts = contacts.map((c) => {
								const name = [c.firstName, c.lastName].filter(Boolean).join(" ") || "(No name)";
								const phones = c.phones.length > 0 ? c.phones.join(", ") : "(No phone)";
								return `${name} | ${phones} | ID: ${c.id}`;
							});

							return {
								content: [
									{
										type: "text",
										text: `Found ${contacts.length} contacts:\n\n${formattedContacts.join("\n")}`,
									},
								],
								isError: false,
							};
						}

						case "get": {
							if (!args.contactId) {
								throw new Error("Contact ID is required for get operation");
							}
							const result = await contactsModule.getContactDetails(args.contactId);
							if (!result.success) {
								return {
									content: [{ type: "text", text: result.message || "Error getting contact details" }],
									isError: true,
								};
							}
							const contact = result.data!;
							
							const lines: string[] = [];
							const fullName = [contact.firstName, contact.lastName].filter(Boolean).join(" ");
							lines.push(`Name: ${fullName || "(No name)"}`);
							if (contact.nickname) lines.push(`Nickname: ${contact.nickname}`);
							if (contact.organization) lines.push(`Organization: ${contact.organization}`);
							if (contact.jobTitle) lines.push(`Job Title: ${contact.jobTitle}`);
							if (contact.birthday) lines.push(`Birthday: ${contact.birthday}`);
							
							if (contact.phones.length > 0) {
								lines.push(`\nPhones:`);
								contact.phones.forEach((p) => lines.push(`  ${p.label}: ${p.value}`));
							}
							
							if (contact.emails.length > 0) {
								lines.push(`\nEmails:`);
								contact.emails.forEach((e) => lines.push(`  ${e.label}: ${e.value}`));
							}
							
							if (contact.addresses.length > 0) {
								lines.push(`\nAddresses:`);
								contact.addresses.forEach((a) => {
									const addrParts = [a.street, a.city, a.state, a.zip, a.country].filter(Boolean);
									lines.push(`  ${a.label}: ${addrParts.join(", ")}`);
								});
							}
							
							if (contact.note) lines.push(`\nNotes: ${contact.note}`);

							return {
								content: [
									{
										type: "text",
										text: lines.join("\n"),
									},
								],
								isError: false,
							};
						}

						default:
							throw new Error(`Unknown operation: ${operation}`);
					}
				} catch (error) {
					const errorMessage = error instanceof Error ? error.message : String(error);
					return {
						content: [
							{
								type: "text",
								text: errorMessage.includes("access") ? errorMessage : `Error accessing contacts: ${errorMessage}`,
							},
						],
						isError: true,
					};
				}
			}

				case "notes": {
					if (!isNotesArgs(args)) {
						throw new Error("Invalid arguments for notes tool");
					}

					try {
						const notesModule = await loadModule("notes");
						const { operation } = args;

						switch (operation) {
							case "search": {
								if (!args.searchText) {
									throw new Error(
										"Search text is required for search operation",
									);
								}

								const searchResult = await notesModule.findNote(args.searchText);
								if (!searchResult.success) {
									return {
										content: [{ type: "text", text: searchResult.message || "Error searching notes" }],
										isError: true,
									};
								}
								const foundNotes = searchResult.data || [];
								return {
									content: [
										{
											type: "text",
											text: foundNotes.length
												? foundNotes
														.map((note: { name: string; content: string }) => `${note.name}:\n${note.content}`)
														.join("\n\n")
												: `No notes found for "${args.searchText}"`,
										},
									],
									isError: false,
								};
							}

							case "list": {
								const listResult = await notesModule.getAllNotes();
								if (!listResult.success) {
									return {
										content: [{ type: "text", text: listResult.message || "Error listing notes" }],
										isError: true,
									};
								}
								const allNotes = listResult.data || [];
								return {
									content: [
										{
											type: "text",
											text: allNotes.length
												? allNotes
														.map((note: { name: string; content: string }) => `${note.name}:\n${note.content}`)
														.join("\n\n")
												: "No notes exist.",
										},
									],
									isError: false,
								};
							}

							case "create": {
								if (!args.title || !args.body) {
									throw new Error(
										"Title and body are required for create operation",
									);
								}

								const result = await notesModule.createNote(
									args.title,
									args.body,
									args.folderName,
								);

								return {
									content: [
										{
											type: "text",
											text: result.success
												? `Created note "${args.title}" in folder "${result.folderName}"${result.usedDefaultFolder ? " (created new folder)" : ""}.`
												: `Failed to create note: ${result.message}`,
										},
									],
									isError: !result.success,
								};
							}

							default:
								throw new Error(`Unknown operation: ${operation}`);
						}
					} catch (error) {
						const errorMessage = error instanceof Error ? error.message : String(error);
						return {
							content: [
								{
									type: "text",
									text: errorMessage.includes("access") ? errorMessage : `Error accessing notes: ${errorMessage}`,
								},
							],
							isError: true,
						};
					}
				}

				case "messages": {
					if (!isMessagesArgs(args)) {
						throw new Error("Invalid arguments for messages tool");
					}

					try {
						const messageModule = await loadModule("message");

						switch (args.operation) {
							case "send": {
								if (!args.phoneNumber || !args.message) {
									throw new Error(
										"Phone number and message are required for send operation",
									);
								}
								await messageModule.sendMessage(args.phoneNumber, args.message);
								return {
									content: [
										{
											type: "text",
											text: `Message sent to ${args.phoneNumber}`,
										},
									],
									isError: false,
								};
							}

							case "read": {
								if (!args.phoneNumber) {
									throw new Error(
										"Phone number is required for read operation",
									);
								}
								const readResult = await messageModule.readMessages(
									args.phoneNumber,
									args.limit,
								);
								if (!readResult.success) {
									return {
										content: [{ type: "text", text: readResult.message || "Error reading messages" }],
										isError: true,
									};
								}
								const messages = readResult.data || [];
								return {
									content: [
										{
											type: "text",
											text:
												messages.length > 0
													? messages
															.map(
																(msg: { date: string; is_from_me: boolean; sender: string; content: string }) =>
																	`[${new Date(msg.date).toLocaleString()}] ${msg.is_from_me ? "Me" : msg.sender}: ${msg.content}`,
															)
															.join("\n")
													: "No messages found",
										},
									],
									isError: false,
								};
							}

							case "schedule": {
								if (!args.phoneNumber || !args.message || !args.scheduledTime) {
									throw new Error(
										"Phone number, message, and scheduled time are required for schedule operation",
									);
								}
								const scheduleResult = await messageModule.scheduleMessage(
									args.phoneNumber,
									args.message,
									new Date(args.scheduledTime),
								);
								if (!scheduleResult.success) {
									return {
										content: [{ type: "text", text: scheduleResult.message || "Error scheduling message" }],
										isError: true,
									};
								}
								const scheduledMsg = scheduleResult.data!;
								return {
									content: [
										{
											type: "text",
											text: `Message scheduled to be sent to ${args.phoneNumber} at ${scheduledMsg.scheduledTime}`,
										},
									],
									isError: false,
								};
							}

							case "unread": {
								const unreadResult = await messageModule.getUnreadMessages(
									args.limit,
								);
								if (!unreadResult.success) {
									return {
										content: [{ type: "text", text: unreadResult.message || "Error getting unread messages" }],
										isError: true,
									};
								}
								const unreadMessages = unreadResult.data || [];

								// Look up contact names for all messages
								const contactsModule = await loadModule("contacts");
								const messagesWithNames = await Promise.all(
									unreadMessages.map(async (msg: { is_from_me: boolean; sender: string; date: string; content: string }) => {
										// Only look up names for messages not from me
										if (!msg.is_from_me) {
											const contactResult =
												await contactsModule.findContactByPhone(msg.sender);
											const contactName = contactResult.success ? contactResult.data : null;
											return {
												...msg,
												displayName: contactName || msg.sender, // Use contact name if found, otherwise use phone/email
											};
										}
										return {
											...msg,
											displayName: "Me",
										};
									}),
								);

								return {
									content: [
										{
											type: "text",
											text:
												messagesWithNames.length > 0
													? `Found ${messagesWithNames.length} unread message(s):\n` +
														messagesWithNames
															.map(
																(msg: { date: string; displayName: string; content: string }) =>
																	`[${new Date(msg.date).toLocaleString()}] From ${msg.displayName}:\n${msg.content}`,
															)
															.join("\n\n")
													: "No unread messages found",
										},
									],
									isError: false,
								};
							}

							default:
								throw new Error(`Unknown operation: ${args.operation}`);
						}
					} catch (error) {
						const errorMessage = error instanceof Error ? error.message : String(error);
						return {
							content: [
								{
									type: "text",
									text: errorMessage.includes("access") ? errorMessage : `Error with messages operation: ${errorMessage}`,
								},
							],
							isError: true,
						};
					}
				}

				case "mail": {
					if (!isMailArgs(args)) {
						throw new Error("Invalid arguments for mail tool");
					}

					try {
						const mailModule = await loadModule("mail");

						switch (args.operation) {
							case "unread": {
								const emails = await mailModule.getUnreadMails({
									account: args.account,
									mailbox: args.mailbox,
									limit: args.limit,
								});

								return {
									content: [
										{
											type: "text",
											text:
												emails.length > 0
													? `Found ${emails.length} unread email(s)${args.account ? ` in account "${args.account}"` : ""}${args.mailbox ? ` in mailbox "${args.mailbox}"` : ""}:\n\n` +
														emails
															.map(
																(email) =>
																	`ID: ${email.id}\n[${email.dateSent}] From: ${email.sender}\nAccount: ${email.accountName}\nMailbox: ${email.mailbox}\nSubject: ${email.subject}\n${email.content}`,
															)
															.join("\n\n---\n\n")
													: `No unread emails found${args.account ? ` in account "${args.account}"` : ""}${args.mailbox ? ` in mailbox "${args.mailbox}"` : ""}`,
										},
									],
									isError: false,
								};
							}

							case "search": {
								if (!args.searchTerm) {
									throw new Error(
										"Search term is required for search operation",
									);
								}
								const emails = await mailModule.searchMails(args.searchTerm, {
									account: args.account,
									mailbox: args.mailbox,
									limit: args.limit,
								});

								return {
									content: [
										{
											type: "text",
											text:
												emails.length > 0
													? `Found ${emails.length} email(s) matching "${args.searchTerm}"${args.account ? ` in account "${args.account}"` : ""}${args.mailbox ? ` in mailbox "${args.mailbox}"` : ""}:\n\n` +
														emails
															.map(
																(email) =>
																	`ID: ${email.id}\n[${email.dateSent}] From: ${email.sender}\nAccount: ${email.accountName}\nMailbox: ${email.mailbox}\nSubject: ${email.subject}\n${email.content}`,
															)
															.join("\n\n---\n\n")
													: `No emails found matching "${args.searchTerm}"${args.account ? ` in account "${args.account}"` : ""}${args.mailbox ? ` in mailbox "${args.mailbox}"` : ""}`,
										},
									],
									isError: false,
								};
							}

							case "send": {
								if (!args.to || !args.subject || !args.body) {
									throw new Error(
										"Recipient (to), subject, and body are required for send operation",
									);
								}
								const result = await mailModule.sendMail({
									to: args.to,
									subject: args.subject,
									body: args.body,
									cc: args.cc,
									bcc: args.bcc,
									fromAccount: args.account,
								});

								return {
									content: [{ type: "text", text: result.message }],
									isError: !result.success,
								};
							}

							case "mailboxes": {
								if (args.account) {
									const mailboxes = await mailModule.getMailboxesForAccount(
										args.account,
									);

									return {
										content: [
											{
												type: "text",
												text:
													mailboxes.length > 0
														? `Found ${mailboxes.length} mailboxes for account "${args.account}":\n\n` +
															mailboxes
																.map(
																	(mb) =>
																		`${mb.name} (${mb.unreadCount} unread, ${mb.messageCount} total)`,
																)
																.join("\n")
														: `No mailboxes found for account "${args.account}". Make sure the account name is correct.`,
											},
										],
										isError: false,
									};
								} else {
									const mailboxes = await mailModule.getMailboxes();

									return {
										content: [
											{
												type: "text",
												text:
													mailboxes.length > 0
														? `Found ${mailboxes.length} mailboxes across all accounts:\n\n` +
															mailboxes
																.map(
																	(mb) =>
																		`[${mb.accountName}] ${mb.name} (${mb.unreadCount} unread, ${mb.messageCount} total)`,
																)
																.join("\n")
														: "No mailboxes found. Make sure Mail app is running and properly configured.",
											},
										],
										isError: false,
									};
								}
							}

							case "accounts": {
								const accounts = await mailModule.getAccounts();

								return {
									content: [
										{
											type: "text",
											text:
												accounts.length > 0
													? `Found ${accounts.length} email account(s):\n\n` +
														accounts
															.map(
																(acct) =>
																	`${acct.name} (${acct.type})${acct.email ? ` - ${acct.email}` : ""}${!acct.enabled ? " [disabled]" : ""}`,
															)
															.join("\n")
													: "No email accounts found. Make sure Mail app is configured with at least one account.",
										},
									],
									isError: false,
								};
							}

							case "latest": {
								const emails = await mailModule.getLatestMails({
									account: args.account,
									mailbox: args.mailbox,
									limit: args.limit,
								});

								return {
									content: [
										{
											type: "text",
											text:
												emails.length > 0
													? `Found ${emails.length} latest email(s)${args.account ? ` in account "${args.account}"` : ""}${args.mailbox ? ` in mailbox "${args.mailbox}"` : ""}:\n\n` +
														emails
															.map(
																(email) =>
																	`ID: ${email.id}\n[${email.dateSent}] From: ${email.sender}\nAccount: ${email.accountName}\nMailbox: ${email.mailbox}\nSubject: ${email.subject}\nRead: ${email.isRead ? "Yes" : "No"}\n${email.content}`,
															)
															.join("\n\n---\n\n")
													: `No emails found${args.account ? ` in account "${args.account}"` : ""}${args.mailbox ? ` in mailbox "${args.mailbox}"` : ""}`,
										},
									],
									isError: false,
								};
							}

							case "read": {
								if (!args.messageId) {
									throw new Error("messageId is required for read operation");
								}
								const message = await mailModule.getMessage({
									messageId: args.messageId,
									offset: args.offset,
									limit: args.limit,
								});

								if (!message) {
									return {
										content: [{ type: "text", text: `Message with ID ${args.messageId} not found` }],
										isError: true,
									};
								}

								const header = `From: ${message.sender}\nTo: ${message.recipients.join(", ") || "(recipients not available)"}\nDate: ${message.dateSent}\nSubject: ${message.subject}\nAccount: ${message.accountName}\nMailbox: ${message.mailbox}\nRead: ${message.isRead ? "Yes" : "No"}\n\nContent (${message.offset + 1}-${message.offset + message.content.length} of ${message.contentLength} chars)${message.hasMore ? " [more available]" : ""}:\n\n`;

								return {
									content: [
										{
											type: "text",
											text: header + message.content,
										},
									],
									isError: false,
								};
							}

							case "grep": {
								if (!args.messageId) {
									throw new Error("messageId is required for grep operation");
								}
								if (!args.pattern) {
									throw new Error("pattern is required for grep operation");
								}
								const result = await mailModule.searchMessageContent({
									messageId: args.messageId,
									pattern: args.pattern,
									contextLines: args.contextLines,
								});

								if (result.matches.length === 0) {
									return {
										content: [{ type: "text", text: `No matches found for pattern "${args.pattern}" in message ${args.messageId}` }],
										isError: false,
									};
								}

								return {
									content: [
										{
											type: "text",
											text: `Found ${result.matches.length} match(es) for "${args.pattern}":\n\n` +
												result.matches
													.map((m) => `Line ${m.line}:\n${m.context}`)
													.join("\n\n---\n\n"),
										},
									],
									isError: false,
								};
							}

							default:
								throw new Error(`Unknown operation: ${args.operation}`);
						}
					} catch (error) {
						const errorMessage = error instanceof Error ? error.message : String(error);
						return {
							content: [
								{
									type: "text",
									text: errorMessage.includes("access") ? errorMessage : `Error with mail operation: ${errorMessage}`,
								},
							],
							isError: true,
						};
					}
				}

				case "reminders": {
					if (!isRemindersArgs(args)) {
						throw new Error("Invalid arguments for reminders tool");
					}

					try {
						const remindersModule = await loadModule("reminders");

						const { operation } = args;

						if (operation === "list") {
							// List all reminders
							const listsResult = await remindersModule.getAllLists();
							const allRemindersResult = await remindersModule.getAllReminders();
							if (!listsResult.success || !allRemindersResult.success) {
								return {
									content: [{ type: "text", text: listsResult.message || allRemindersResult.message || "Error listing reminders" }],
									isError: true,
								};
							}
							const lists = listsResult.data || [];
							const allReminders = allRemindersResult.data || [];
							return {
								content: [
									{
										type: "text",
										text: `Found ${lists.length} lists and ${allReminders.length} reminders.`,
									},
								],
								lists,
								reminders: allReminders,
								isError: false,
							};
						} else if (operation === "search") {
							// Search for reminders
							const { searchText } = args;
							const searchResult = await remindersModule.searchReminders(
								searchText!,
							);
							if (!searchResult.success) {
								return {
									content: [{ type: "text", text: searchResult.message || "Error searching reminders" }],
									isError: true,
								};
							}
							const results = searchResult.data || [];
							return {
								content: [
									{
										type: "text",
										text:
											results.length > 0
												? `Found ${results.length} reminders matching "${searchText}".`
												: `No reminders found matching "${searchText}".`,
									},
								],
								reminders: results,
								isError: false,
							};
						} else if (operation === "open") {
							// Open a reminder
							const { searchText } = args;
							const result = await remindersModule.openReminder(searchText!);
							const reminder = result.success && result.data ? result.data : null;
							return {
								content: [
									{
										type: "text",
										text: result.success
											? `Opened Reminders app. Found reminder: ${reminder?.name}`
											: result.message || "Error opening reminder",
									},
								],
								success: result.success,
								reminder,
								isError: !result.success,
							};
						} else if (operation === "create") {
							// Create a reminder
							const { name, listName, notes, dueDate } = args;
							const createResult = await remindersModule.createReminder(
								name!,
								listName,
								notes,
								dueDate,
							);
							if (!createResult.success) {
								return {
									content: [{ type: "text", text: createResult.message || "Error creating reminder" }],
									isError: true,
								};
							}
							const createdReminder = createResult.data!;
							return {
								content: [
									{
										type: "text",
										text: `Created reminder "${createdReminder.name}" ${listName ? `in list "${listName}"` : ""}.`,
									},
								],
								success: true,
								reminder: createdReminder,
								isError: false,
							};
						} else if (operation === "listById") {
							// Get reminders from a specific list by ID
							const { listId, props } = args;
							const listByIdResult = await remindersModule.getRemindersFromListById(
								listId!,
								props,
							);
							if (!listByIdResult.success) {
								return {
									content: [{ type: "text", text: listByIdResult.message || "Error getting reminders from list" }],
									isError: true,
								};
							}
							const results = listByIdResult.data || [];
							return {
								content: [
									{
										type: "text",
										text:
											results.length > 0
												? `Found ${results.length} reminders in list with ID "${listId}".`
												: `No reminders found in list with ID "${listId}".`,
									},
								],
								reminders: results,
								isError: false,
							};
						}

						return {
							content: [
								{
									type: "text",
									text: "Unknown operation",
								},
							],
							isError: true,
						};
					} catch (error) {
						console.error("Error in reminders tool:", error);
						const errorMessage = error instanceof Error ? error.message : String(error);
						return {
							content: [
								{
									type: "text",
									text: errorMessage.includes("access") ? errorMessage : `Error in reminders tool: ${errorMessage}`,
								},
							],
							isError: true,
						};
					}
				}


				case "calendar": {
					if (!isCalendarArgs(args)) {
						throw new Error("Invalid arguments for calendar tool");
					}

					try {
						const calendarModule = await loadModule("calendar");
						const { operation } = args;

						switch (operation) {
							case "search": {
								const { searchText, limit, fromDate, toDate } = args;
								const searchResult = await calendarModule.searchEvents(
									searchText!,
									limit,
									fromDate,
									toDate,
								);
								if (!searchResult.success) {
									return {
										content: [{ type: "text", text: searchResult.message || "Error searching events" }],
										isError: true,
									};
								}
								const events = searchResult.data || [];

								return {
									content: [
										{
											type: "text",
											text:
												events.length > 0
													? `Found ${events.length} events matching "${searchText}":\n\n${events
															.map(
																(event) =>
																	`${event.title} (${new Date(event.startDate!).toLocaleString()} - ${new Date(event.endDate!).toLocaleString()})\n` +
																	`Location: ${event.location || "Not specified"}\n` +
																	`Calendar: ${event.calendarName}\n` +
																	`ID: ${event.id}\n` +
																	`${event.notes ? `Notes: ${event.notes}\n` : ""}`,
															)
															.join("\n\n")}`
													: `No events found matching "${searchText}".`,
										},
									],
									isError: false,
								};
							}

							case "open": {
								const { eventId } = args;
								const result = await calendarModule.openEvent(eventId!);

								return {
									content: [
										{
											type: "text",
											text: result.success
												? result.message || "Event opened"
												: `Error opening event: ${result.message}`,
										},
									],
									isError: !result.success,
								};
							}

							case "list": {
								const { limit, fromDate, toDate } = args;
								const listResult = await calendarModule.getEvents(
									limit,
									fromDate,
									toDate,
								);
								if (!listResult.success) {
									return {
										content: [{ type: "text", text: listResult.message || "Error listing events" }],
										isError: true,
									};
								}
								const events = listResult.data || [];

								const startDateText = fromDate
									? new Date(fromDate).toLocaleDateString()
									: "today";
								const endDateText = toDate
									? new Date(toDate).toLocaleDateString()
									: "next 7 days";

								return {
									content: [
										{
											type: "text",
											text:
												events.length > 0
													? `Found ${events.length} events from ${startDateText} to ${endDateText}:\n\n${events
															.map(
																(event) =>
																	`${event.title} (${new Date(event.startDate!).toLocaleString()} - ${new Date(event.endDate!).toLocaleString()})\n` +
																	`Location: ${event.location || "Not specified"}\n` +
																	`Calendar: ${event.calendarName}\n` +
																	`ID: ${event.id}`,
															)
															.join("\n\n")}`
													: `No events found from ${startDateText} to ${endDateText}.`,
										},
									],
									isError: false,
								};
							}

							case "create": {
								const {
									title,
									startDate,
									endDate,
									location,
									notes,
									isAllDay,
									calendarName,
								} = args;
								const createResult = await calendarModule.createEvent(
									title!,
									startDate!,
									endDate!,
									location,
									notes,
									isAllDay,
									calendarName,
								);
								const eventId = createResult.success && createResult.data ? createResult.data.eventId : null;
								return {
									content: [
										{
											type: "text",
											text: createResult.success
												? `${createResult.message || "Event created"} Event scheduled from ${new Date(startDate!).toLocaleString()} to ${new Date(endDate!).toLocaleString()}${eventId ? `\nEvent ID: ${eventId}` : ""}`
												: `Error creating event: ${createResult.message}`,
										},
									],
									isError: !createResult.success,
								};
							}

							default:
								throw new Error(`Unknown calendar operation: ${operation}`);
						}
					} catch (error) {
						const errorMessage = error instanceof Error ? error.message : String(error);
						return {
							content: [
								{
									type: "text",
									text: errorMessage.includes("access") ? errorMessage : `Error in calendar tool: ${errorMessage}`,
								},
							],
							isError: true,
						};
					}
				}

				case "maps": {
					if (!isMapsArgs(args)) {
						throw new Error("Invalid arguments for maps tool");
					}

					try {
						const mapsModule = await loadModule("maps");
						const { operation } = args;

						switch (operation) {
							case "search": {
								const { query, limit } = args;
								if (!query) {
									throw new Error(
										"Search query is required for search operation",
									);
								}

								const result = await mapsModule.searchLocations(query, limit);

								return {
									content: [
										{
											type: "text",
											text: result.success
												? `${result.message}\n\n${result.locations
														.map(
															(location) =>
																`Name: ${location.name}\n` +
																`Address: ${location.address}\n` +
																`${location.latitude && location.longitude ? `Coordinates: ${location.latitude}, ${location.longitude}\n` : ""}`,
														)
														.join("\n\n")}`
												: `${result.message}`,
										},
									],
									isError: !result.success,
								};
							}

							case "save": {
								const { name, address } = args;
								if (!name || !address) {
									throw new Error(
										"Name and address are required for save operation",
									);
								}

								const result = await mapsModule.saveLocation(name, address);

								return {
									content: [
										{
											type: "text",
											text: result.message,
										},
									],
									isError: !result.success,
								};
							}

							case "pin": {
								const { name, address } = args;
								if (!name || !address) {
									throw new Error(
										"Name and address are required for pin operation",
									);
								}

								const result = await mapsModule.dropPin(name, address);

								return {
									content: [
										{
											type: "text",
											text: result.message,
										},
									],
									isError: !result.success,
								};
							}

							case "directions": {
								const { fromAddress, toAddress, transportType } = args;
								if (!fromAddress || !toAddress) {
									throw new Error(
										"From and to addresses are required for directions operation",
									);
								}

								const result = await mapsModule.getDirections(
									fromAddress,
									toAddress,
									transportType as "driving" | "walking" | "transit",
								);

								return {
									content: [
										{
											type: "text",
											text: result.message,
										},
									],
									isError: !result.success,
								};
							}

							case "listGuides": {
								const result = await mapsModule.listGuides();

								return {
									content: [
										{
											type: "text",
											text: result.message,
										},
									],
									isError: !result.success,
								};
							}

							case "addToGuide": {
								const { address, guideName } = args;
								if (!address || !guideName) {
									throw new Error(
										"Address and guideName are required for addToGuide operation",
									);
								}

								const result = await mapsModule.addToGuide(address, guideName);

								return {
									content: [
										{
											type: "text",
											text: result.message,
										},
									],
									isError: !result.success,
								};
							}

							case "createGuide": {
								const { guideName } = args;
								if (!guideName) {
									throw new Error(
										"Guide name is required for createGuide operation",
									);
								}

								const result = await mapsModule.createGuide(guideName);

								return {
									content: [
										{
											type: "text",
											text: result.message,
										},
									],
									isError: !result.success,
								};
							}

							default:
								throw new Error(`Unknown maps operation: ${operation}`);
						}
					} catch (error) {
						const errorMessage = error instanceof Error ? error.message : String(error);
						return {
							content: [
								{
									type: "text",
									text: errorMessage.includes("access") ? errorMessage : `Error in maps tool: ${errorMessage}`,
								},
							],
							isError: true,
						};
					}
				}

				default:
					return {
						content: [{ type: "text", text: `Unknown tool: ${name}` }],
						isError: true,
					};
			}
		} catch (error) {
			return {
				content: [
					{
						type: "text",
						text: `Error: ${error instanceof Error ? error.message : String(error)}`,
					},
				],
				isError: true,
			};
		}
	});

	// Start the server transport
	console.error("Setting up MCP server transport...");

	(async () => {
		try {
			console.error("Initializing transport...");
			const transport = new StdioServerTransport();

			// Ensure stdout is only used for JSON messages
			console.error("Setting up stdout filter...");
			const originalStdoutWrite = process.stdout.write.bind(process.stdout);
			process.stdout.write = (chunk: any, encoding?: any, callback?: any) => {
				// Only allow JSON messages to pass through
				if (typeof chunk === "string" && !chunk.startsWith("{")) {
					console.error("Filtering non-JSON stdout message");
					return true; // Silently skip non-JSON messages
				}
				return originalStdoutWrite(chunk, encoding, callback);
			};

			console.error("Connecting transport to server...");
			await server.connect(transport);
			console.error("Server connected successfully!");
		} catch (error) {
			console.error("Failed to initialize MCP server:", error);
			process.exit(1);
		}
	})();
}

// Helper functions for argument type checking
function isContactsArgs(args: unknown): args is {
	operation: "search" | "list" | "get";
	name?: string;
	contactId?: string;
	limit?: number;
} {
	if (typeof args !== "object" || args === null) {
		return false;
	}

	const { operation } = args as { operation?: unknown };
	if (typeof operation !== "string") {
		return false;
	}

	if (!["search", "list", "get"].includes(operation)) {
		return false;
	}

	if (operation === "search") {
		const { name } = args as { name?: unknown };
		if (typeof name !== "string" || name === "") {
			return false;
		}
	}

	if (operation === "get") {
		const { contactId } = args as { contactId?: unknown };
		if (typeof contactId !== "string" || contactId === "") {
			return false;
		}
	}

	const { limit } = args as { limit?: unknown };
	if (limit !== undefined && typeof limit !== "number") {
		return false;
	}

	return true;
}

function isNotesArgs(args: unknown): args is {
	operation: "search" | "list" | "create";
	searchText?: string;
	title?: string;
	body?: string;
	folderName?: string;
} {
	if (typeof args !== "object" || args === null) {
		return false;
	}

	const { operation } = args as { operation?: unknown };
	if (typeof operation !== "string") {
		return false;
	}

	if (!["search", "list", "create"].includes(operation)) {
		return false;
	}

	// Validate fields based on operation
	if (operation === "search") {
		const { searchText } = args as { searchText?: unknown };
		if (typeof searchText !== "string" || searchText === "") {
			return false;
		}
	}

	if (operation === "create") {
		const { title, body } = args as { title?: unknown; body?: unknown };
		if (typeof title !== "string" || title === "" || typeof body !== "string") {
			return false;
		}

		// Check folderName if provided
		const { folderName } = args as { folderName?: unknown };
		if (
			folderName !== undefined &&
			(typeof folderName !== "string" || folderName === "")
		) {
			return false;
		}
	}

	return true;
}

function isMessagesArgs(args: unknown): args is {
	operation: "send" | "read" | "schedule" | "unread";
	phoneNumber?: string;
	message?: string;
	limit?: number;
	scheduledTime?: string;
} {
	if (typeof args !== "object" || args === null) return false;

	const { operation, phoneNumber, message, limit, scheduledTime } = args as any;

	if (
		!operation ||
		!["send", "read", "schedule", "unread"].includes(operation)
	) {
		return false;
	}

	// Validate required fields based on operation
	switch (operation) {
		case "send":
		case "schedule":
			if (!phoneNumber || !message) return false;
			if (operation === "schedule" && !scheduledTime) return false;
			break;
		case "read":
			if (!phoneNumber) return false;
			break;
		case "unread":
			// No additional required fields
			break;
	}

	// Validate field types if present
	if (phoneNumber && typeof phoneNumber !== "string") return false;
	if (message && typeof message !== "string") return false;
	if (limit && typeof limit !== "number") return false;
	if (scheduledTime && typeof scheduledTime !== "string") return false;

	return true;
}

function isMailArgs(args: unknown): args is {
	operation: "unread" | "search" | "send" | "mailboxes" | "accounts" | "latest" | "read" | "grep";
	account?: string;
	mailbox?: string;
	limit?: number;
	offset?: number;
	searchTerm?: string;
	to?: string;
	subject?: string;
	body?: string;
	cc?: string;
	bcc?: string;
	messageId?: string;
	pattern?: string;
	contextLines?: number;
} {
	if (typeof args !== "object" || args === null) return false;

	const {
		operation,
		account,
		mailbox,
		limit,
		offset,
		searchTerm,
		to,
		subject,
		body,
		cc,
		bcc,
		messageId,
		pattern,
		contextLines,
	} = args as any;

	if (
		!operation ||
		!["unread", "search", "send", "mailboxes", "accounts", "latest", "read", "grep"].includes(
			operation,
		)
	) {
		return false;
	}

	switch (operation) {
		case "search":
			if (!searchTerm || typeof searchTerm !== "string") return false;
			break;
		case "send":
			if (
				!to ||
				typeof to !== "string" ||
				!subject ||
				typeof subject !== "string" ||
				!body ||
				typeof body !== "string"
			)
				return false;
			break;
		case "read":
			if (!messageId || typeof messageId !== "string") return false;
			break;
		case "grep":
			if (!messageId || typeof messageId !== "string") return false;
			if (!pattern || typeof pattern !== "string") return false;
			break;
		case "unread":
		case "mailboxes":
		case "accounts":
		case "latest":
			break;
	}

	if (account && typeof account !== "string") return false;
	if (mailbox && typeof mailbox !== "string") return false;
	if (limit && typeof limit !== "number") return false;
	if (offset && typeof offset !== "number") return false;
	if (cc && typeof cc !== "string") return false;
	if (bcc && typeof bcc !== "string") return false;
	if (messageId && typeof messageId !== "string") return false;
	if (pattern && typeof pattern !== "string") return false;
	if (contextLines && typeof contextLines !== "number") return false;

	return true;
}

function isRemindersArgs(args: unknown): args is {
	operation: "list" | "search" | "open" | "create" | "listById";
	searchText?: string;
	name?: string;
	listName?: string;
	listId?: string;
	props?: string[];
	notes?: string;
	dueDate?: string;
} {
	if (typeof args !== "object" || args === null) {
		return false;
	}

	const { operation } = args as any;
	if (typeof operation !== "string") {
		return false;
	}

	if (!["list", "search", "open", "create", "listById"].includes(operation)) {
		return false;
	}

	// For search and open operations, searchText is required
	if (
		(operation === "search" || operation === "open") &&
		(typeof (args as any).searchText !== "string" ||
			(args as any).searchText === "")
	) {
		return false;
	}

	// For create operation, name is required
	if (
		operation === "create" &&
		(typeof (args as any).name !== "string" || (args as any).name === "")
	) {
		return false;
	}

	// For listById operation, listId is required
	if (
		operation === "listById" &&
		(typeof (args as any).listId !== "string" || (args as any).listId === "")
	) {
		return false;
	}

	return true;
}


function isCalendarArgs(args: unknown): args is {
	operation: "search" | "open" | "list" | "create";
	searchText?: string;
	eventId?: string;
	limit?: number;
	fromDate?: string;
	toDate?: string;
	title?: string;
	startDate?: string;
	endDate?: string;
	location?: string;
	notes?: string;
	isAllDay?: boolean;
	calendarName?: string;
} {
	if (typeof args !== "object" || args === null) {
		return false;
	}

	const { operation } = args as { operation?: unknown };
	if (typeof operation !== "string") {
		return false;
	}

	if (!["search", "open", "list", "create"].includes(operation)) {
		return false;
	}

	// Check that required parameters are present for each operation
	if (operation === "search") {
		const { searchText } = args as { searchText?: unknown };
		if (typeof searchText !== "string") {
			return false;
		}
	}

	if (operation === "open") {
		const { eventId } = args as { eventId?: unknown };
		if (typeof eventId !== "string") {
			return false;
		}
	}

	if (operation === "create") {
		const { title, startDate, endDate } = args as {
			title?: unknown;
			startDate?: unknown;
			endDate?: unknown;
		};

		if (
			typeof title !== "string" ||
			typeof startDate !== "string" ||
			typeof endDate !== "string"
		) {
			return false;
		}
	}

	return true;
}

function isMapsArgs(args: unknown): args is {
	operation:
		| "search"
		| "save"
		| "directions"
		| "pin"
		| "listGuides"
		| "addToGuide"
		| "createGuide";
	query?: string;
	limit?: number;
	name?: string;
	address?: string;
	fromAddress?: string;
	toAddress?: string;
	transportType?: string;
	guideName?: string;
} {
	if (typeof args !== "object" || args === null) {
		return false;
	}

	const { operation } = args as { operation?: unknown };
	if (typeof operation !== "string") {
		return false;
	}

	if (
		![
			"search",
			"save",
			"directions",
			"pin",
			"listGuides",
			"addToGuide",
			"createGuide",
		].includes(operation)
	) {
		return false;
	}

	// Check that required parameters are present for each operation
	if (operation === "search") {
		const { query } = args as { query?: unknown };
		if (typeof query !== "string" || query === "") {
			return false;
		}
	}

	if (operation === "save" || operation === "pin") {
		const { name, address } = args as { name?: unknown; address?: unknown };
		if (
			typeof name !== "string" ||
			name === "" ||
			typeof address !== "string" ||
			address === ""
		) {
			return false;
		}
	}

	if (operation === "directions") {
		const { fromAddress, toAddress } = args as {
			fromAddress?: unknown;
			toAddress?: unknown;
		};
		if (
			typeof fromAddress !== "string" ||
			fromAddress === "" ||
			typeof toAddress !== "string" ||
			toAddress === ""
		) {
			return false;
		}

		// Check transportType if provided
		const { transportType } = args as { transportType?: unknown };
		if (
			transportType !== undefined &&
			(typeof transportType !== "string" ||
				!["driving", "walking", "transit"].includes(transportType))
		) {
			return false;
		}
	}

	if (operation === "createGuide") {
		const { guideName } = args as { guideName?: unknown };
		if (typeof guideName !== "string" || guideName === "") {
			return false;
		}
	}

	if (operation === "addToGuide") {
		const { address, guideName } = args as {
			address?: unknown;
			guideName?: unknown;
		};
		if (
			typeof address !== "string" ||
			address === "" ||
			typeof guideName !== "string" ||
			guideName === ""
		) {
			return false;
		}
	}

	return true;
}
