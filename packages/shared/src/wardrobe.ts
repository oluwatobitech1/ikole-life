// Everything a player can wear, for the character creator. Original, generic clothing: no brands or logos.
// Some pieces unlock as the player collects town tokens (one for every 5).
import type { Build, Look } from "./characters";

export type Option<T extends string> = { id: T; label: string; unlock?: number };
export const WARDROBE = {
  skin: ["#f1c9a5", "#e0b48a", "#c68642", "#a86b3c", "#8d5524", "#6f4320", "#563218", "#3d2314"],
  hairColor: ["#0e0b09", "#2a1a10", "#4a2c1a", "#7a4a26", "#8a8a8a", "#d9c28a", "#7a2f4a"],
  colours: ["#26347a", "#2f6b4f", "#a8432a", "#d99a2b", "#6b3f8c", "#222831", "#e8761f", "#e58fb2", "#f4f1ea", "#1f8a9e", "#b8232f", "#556b2f"],
  trousers: ["#2b3347", "#1b1c1f", "#5a4a3a", "#3f5a7a", "#e6dcc8", "#2f4a2f"],
  shoeColour: ["#ebe8e1", "#1b1c1f", "#b8232f", "#8a5a33", "#26347a"],
  hair: [
    { id: "short", label: "Short" }, { id: "lowcut", label: "Low cut" }, { id: "afro", label: "Afro" }, { id: "braids", label: "Braids" },
    { id: "cornrows", label: "Cornrows" }, { id: "bun", label: "Bun" }, { id: "wrap", label: "Gele (head wrap)" }, { id: "bald", label: "Shaved" },
    { id: "locs", label: "Locs", unlock: 3 },
  ] as Option<Look["hair"]>[],
  outfitStyle: [
    { id: "tee", label: "T-shirt" }, { id: "polo", label: "Polo shirt" }, { id: "tunic", label: "Long tunic" },
    { id: "kaftan", label: "Kaftan", unlock: 5 }, { id: "agbada", label: "Agbada", unlock: 1 },
  ] as Option<Look["outfitStyle"]>[],
  pattern: [{ id: "plain", label: "Plain" }, { id: "stripes", label: "Stripes" }, { id: "ankara", label: "Ankara-style print", unlock: 4 }] as Option<NonNullable<Look["pattern"]>>[],
  shoes: [{ id: "sneakers", label: "Trainers" }, { id: "sandals", label: "Sandals" }, { id: "boots", label: "Boots" }] as Option<NonNullable<Look["shoes"]>>[],
  accessory: [
    { id: "none", label: "None" }, { id: "glasses", label: "Glasses" }, { id: "cap", label: "Cap" }, { id: "scarf", label: "Scarf" },
    { id: "watch", label: "Watch" }, { id: "fila", label: "Fila cap", unlock: 2 }, { id: "beads", label: "Beads", unlock: 6 },
  ] as Option<Look["accessory"]>[],
};

/** How many unlocks a player has: one for every 5 tokens collected. */
export const unlocksFor = (tokens: number) => Math.floor(tokens / 5);

export type PlayerProfile = { name: string; build: Build; look: Look };

const hex = (v: unknown, list: string[], d: string) => (typeof v === "string" && list.includes(v) ? v : d);
const one = <T extends string>(v: unknown, list: Option<T>[], d: T, unlocked: number) => (list.some((o) => o.id === v && (o.unlock ?? 0) <= unlocked) ? (v as T) : d);

/** Turns a stored profile back into a valid one. Unknown or still-locked choices fall back to defaults. */
export function sanitiseProfile(raw: unknown, unlocked: number, fallback: PlayerProfile): PlayerProfile {
  if (typeof raw !== "object" || raw === null) return fallback;
  const r = raw as Record<string, unknown>, l = (r.look ?? {}) as Record<string, unknown>;
  const name = typeof r.name === "string" ? r.name.replace(/[^\p{L}\p{N} '.-]/gu, "").trim().slice(0, 20) : "";
  return {
    name: name || fallback.name,
    build: r.build === "female" ? "female" : "male",
    look: {
      skin: hex(l.skin, WARDROBE.skin, fallback.look.skin), hairColor: hex(l.hairColor, WARDROBE.hairColor, fallback.look.hairColor),
      outfit: hex(l.outfit, WARDROBE.colours, fallback.look.outfit),
      hair: one(l.hair, WARDROBE.hair, fallback.look.hair, unlocked), outfitStyle: one(l.outfitStyle, WARDROBE.outfitStyle, fallback.look.outfitStyle, unlocked),
      accessory: one(l.accessory, WARDROBE.accessory, fallback.look.accessory, unlocked), pattern: one(l.pattern, WARDROBE.pattern, "plain", unlocked),
      shoes: one(l.shoes, WARDROBE.shoes, "sneakers", unlocked), trousers: hex(l.trousers, WARDROBE.trousers, "#2b3347"), shoeColour: hex(l.shoeColour, WARDROBE.shoeColour, "#ebe8e1"),
    },
  };
}
