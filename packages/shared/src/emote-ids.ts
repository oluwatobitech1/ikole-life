// The emote names, shared by the game and the multiplayer protocol.
export const EMOTE_IDS = ["wave", "dance", "greet", "laugh", "celebrate", "sit", "point", "thumbs"] as const;
export type EmoteName = (typeof EMOTE_IDS)[number];
