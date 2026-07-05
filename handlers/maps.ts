import { type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { MapsSchema } from "../schemas.js";
import type { ToolHandler } from "./types.js";

async function loadMaps() {
  return (await import("../utils/maps.js")).default;
}

function textResponse(text: string, isError = false): CallToolResult {
  return {
    content: [{ type: "text", text }],
    isError,
  };
}

export const handleMaps: ToolHandler = async (args) => {
  const parsed = MapsSchema.parse(args);
  const mapsModule = await loadMaps();

  try {
    switch (parsed.operation) {
      case "search": {
        if (!parsed.query) {
          return textResponse("Search query is required for search operation", true);
        }
        const result = await mapsModule.searchLocations(parsed.query, parsed.limit);
        if (!result.success) {
          return textResponse(result.message || "Error searching locations", true);
        }
        if (result.locations.length === 0) {
          return textResponse(`No locations found for "${parsed.query}".`);
        }
        const formatted = result.locations.map(
          (loc: { name: string; address: string; latitude: number | null; longitude: number | null }) =>
            `Name: ${loc.name}\nAddress: ${loc.address}\n${loc.latitude && loc.longitude ? `Coordinates: ${loc.latitude}, ${loc.longitude}\n` : ""}`,
        );
        return textResponse(`${result.message}\n\n${formatted.join("\n\n")}`);
      }

      case "save": {
        if (!parsed.name || !parsed.address) {
          return textResponse("Name and address are required for save operation", true);
        }
        const result = await mapsModule.saveLocation(parsed.name, parsed.address);
        return textResponse(result.message, !result.success);
      }

      case "pin": {
        if (!parsed.name || !parsed.address) {
          return textResponse("Name and address are required for pin operation", true);
        }
        const result = await mapsModule.dropPin(parsed.name, parsed.address);
        return textResponse(result.message, !result.success);
      }

      case "directions": {
        if (!parsed.fromAddress || !parsed.toAddress) {
          return textResponse("From and to addresses are required for directions operation", true);
        }
        const result = await mapsModule.getDirections(
          parsed.fromAddress,
          parsed.toAddress,
          parsed.transportType as "driving" | "walking" | "transit",
        );
        return textResponse(result.message, !result.success);
      }

      case "listGuides": {
        const result = await mapsModule.listGuides();
        return textResponse(result.message, !result.success);
      }

      case "addToGuide": {
        if (!parsed.address || !parsed.guideName) {
          return textResponse("Address and guideName are required for addToGuide operation", true);
        }
        const result = await mapsModule.addToGuide(parsed.address, parsed.guideName);
        return textResponse(result.message, !result.success);
      }

      case "createGuide": {
        if (!parsed.guideName) {
          return textResponse("Guide name is required for createGuide operation", true);
        }
        const result = await mapsModule.createGuide(parsed.guideName);
        return textResponse(result.message, !result.success);
      }

      default:
        return textResponse(`Unknown maps operation: ${parsed.operation}`, true);
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return textResponse(
      errorMessage.includes("access") ? errorMessage : `Error in maps tool: ${errorMessage}`,
      true,
    );
  }
};