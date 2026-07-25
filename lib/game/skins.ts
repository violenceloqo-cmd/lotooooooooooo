// The three playable "Trader" skins. Sprites live in public/game/ and were
// generated as transparent pixel-art cutouts (see scripts/process-sprites.js).

export type SkinId = "punk" | "suit" | "hacker";

export interface Skin {
  id: SkinId;
  name: string;
  tagline: string;
  src: string;
  accent: string;
}

export const SKINS: Skin[] = [
  {
    id: "punk",
    name: "MOHAWK",
    tagline: "Full port, no stop-loss",
    src: "/game/trader-punk.png",
    accent: "#14f195",
  },
  {
    id: "suit",
    name: "SUIT",
    tagline: "Sells the top, buys your bags",
    src: "/game/trader-suit.png",
    accent: "#9945ff",
  },
  {
    id: "hacker",
    name: "HACKER",
    tagline: "Reads the chain before it prints",
    src: "/game/trader-hacker.png",
    accent: "#00c2ff",
  },
];

export function skinById(id: string | null | undefined): Skin {
  return SKINS.find((s) => s.id === id) ?? SKINS[0];
}
