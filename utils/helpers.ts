export interface OperationResult<T> {
	success: boolean;
	data?: T;
	message?: string;
}

export function escapeAppleScriptString(str: string): string {
	if (!str) return "";
	return str.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export const APPLESCRIPT_JSON_HELPERS = `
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

export function safeParseJSON<T>(jsonString: string, fallback: T): T {
	try {
		return JSON.parse(jsonString) as T;
	} catch (error) {
		try {
			const sanitized = jsonString
				.replace(/[\x00-\x1F\x7F]/g, (char) => {
					if (char === "\n") return "\\n";
					if (char === "\r") return "\\r";
					if (char === "\t") return "\\t";
					return "";
				})
				.replace(/[\uFFF0-\uFFFF]/g, "");
			return JSON.parse(sanitized) as T;
		} catch (secondError) {
			console.error("Failed to parse JSON from AppleScript:", error);
			return fallback;
		}
	}
}
