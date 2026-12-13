// The characters a player can pick. Each has a portrait for the picker and a look for the person walking in the town.
import type { Avatar } from "./index";

/**
 * How a character looks in the 3D town. It extends the signed-in avatar (whose fixed lists are checked by the security
 * rules) with extra styles that only guests' locally saved characters use. Every value maps to a built-in shape or colour.
 */
export type Look = Omit<Avatar, "skin" | "hairColor" | "outfit" | "hair" | "outfitStyle" | "accessory"> & {
  skin: string; hairColor: string; outfit: string;
  hair: Avatar["hair"] | "cornrows" | "locs" | "bun" | "lowcut";
  outfitStyle: Avatar["outfitStyle"] | "agbada" | "kaftan" | "polo";
  accessory: Avatar["accessory"] | "fila" | "beads" | "watch";
  pattern?: "plain" | "ankara" | "stripes";
  trousers?: string;
  shoes?: "sneakers" | "sandals" | "boots";
  shoeColour?: string;
};
export type Build = "male" | "female";
export type Character = { id: string; name: string; build: Build; portrait: string; look: Look };

export const CHARACTERS: Character[] = [
  { id: "tobi", name: "Tobi", build: "male", portrait: "/characters/tobi.png", look: { skin: "#6b3f22", hair: "short", hairColor: "#16100c", outfit: "#e8761f", outfitStyle: "tee", accessory: "none" } },
  { id: "mei", name: "Mei", build: "female", portrait: "/characters/mei.png", look: { skin: "#e6b99a", hair: "braids", hairColor: "#2e2250", outfit: "#6b7a3a", outfitStyle: "tee", accessory: "none" } },
  { id: "daniel", name: "Daniel", build: "male", portrait: "/characters/daniel.png", look: { skin: "#e9c3a2", hair: "short", hairColor: "#8f8f8f", outfit: "#243a6b", outfitStyle: "tee", accessory: "glasses" } },
  { id: "sofia", name: "Sofia", build: "female", portrait: "/characters/sofia.png", look: { skin: "#c98a5f", hair: "braids", hairColor: "#1f1511", outfit: "#e58fb2", outfitStyle: "tee", accessory: "none" } },
];
export const DEFAULT_CHARACTER = CHARACTERS[0];
export const characterById = (id: string | null | undefined): Character => CHARACTERS.find((c) => c.id === id) ?? DEFAULT_CHARACTER;
