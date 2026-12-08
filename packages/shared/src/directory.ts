// Street and road names of Ikole-Ekiti, grouped by neighbourhood.
//
// SOURCE: the project owner's "Ikole-Ekiti Street and Road Directory" (December 2026). Its own note says this is a
// preliminary compilation: not official, not verified, not exhaustive. Some names may be alternate spellings or repeat
// across neighbourhoods. It gives names only: no directions, coordinates or routes. Nothing here may be shown as verified
// until it has been checked against a current map, local residents or the local government authority.

export type Neighbourhood = { slug: string; name: string; streets: string[] };

export const DIRECTORY_STATUS = "Unverified" as const;

export const NEIGHBOURHOODS: Neighbourhood[] = [
  { slug: "omodowa", name: "Omodowa", streets: ["Abe Compound", "Abebi Road", "Aber Street", "Abraham/Abe Avenue", "Alea Street", "Bolorunduro Street", "Eluyo Street", "Ijomun Street", "Ikole Extension", "Iyinmi Street", "Ogbonragaja Street", "Ogundana Close", "Old Lodi Street", "Old Methodist Church Avenue"] },
  { slug: "usin", name: "Usin", streets: ["Abebi Road", "Ifaki Road", "Ijemo", "Isalu", "Itano", "St. Mary Girls area", "Secondary School Road"] },
  { slug: "ilotin", name: "Ilotin", streets: ["Abebi Road", "Alakara Street", "Aloke Street", "Arigidi Street", "Ilaro Street", "Ilore Street", "Ita Asope Road", "Iwaro Road", "Iworo Street", "Odo Ile Street", "Ogbontitun Street", "Omi Omo Street"] },
  { slug: "oke-iru", name: "Oke Iru", streets: ["Ipebi Street", "Ara Road", "Oke Alede Street", "Odo Ila Street", "Adebayo Avenue"] },
  { slug: "ikoyi-ikoro", name: "Ikoyi Ikoro", streets: ["Aduralere Street", "Aofin Street", "Fagbesa Street", "Ijisu", "Iledin Street", "Ilogbo Street", "Iloye Street", "Inisemo Odo Street", "Inisemo Street", "Iteta Street", "Kolawole Street", "Mercy Street", "Obadare Street", "Odi-Olowo Street", "Ogundana Street", "St. James Street", "Umoo Street"] },
  { slug: "idemo", name: "Idemo", streets: ["Akinsale Road", "Eti Esokosakin Street", "Eti Urje Street", "Ijesha-Isu Road", "Ilesa Kole Street", "Iloda Street", "Iroko Aboripete Street", "Isunrin Street", "Odo Isunrin Street", "Oguntuase Close", "Oke Idemo Street", "Oke Ilabo Street", "Oke Ilaja Street", "Oke Iloro Street", "Oke Isunrin Street", "Oke Ori Egunrun Street", "Oke Oru Street", "Omodoke Street", "Udi Awe Street"] },
  { slug: "st-peters", name: "St. Peters", streets: ["Aiyetoro Street", "Apare Street", "Ibase Street", "Ibete Street", "Igando Street", "Ijawo Street", "Ijoka Street", "Ijoko Street", "Isaja Street", "Ita Ohoo", "Obake Road", "Oke Ahun Street", "Oke Obo Street", "Okefa Street", "Orere Ido Street", "Waterworks Road (Eti Oni)"] },
  { slug: "online-road-maps-and-directories", name: "Online road maps and directories", streets: [] },
  { slug: "verification-before-use", name: "Verification before use", streets: [] },
];

export type StreetKind = "Street" | "Road" | "Close" | "Avenue" | "Named place";
/** Taken from the last word of the name as written. Names without one of these words are shown as a named place. */
export function streetKind(name: string): StreetKind {
  const w = name.replace(/\(.*\)/, "").trim().split(/\s+/).pop()?.toLowerCase();
  return w === "street" ? "Street" : w === "road" ? "Road" : w === "close" ? "Close" : w === "avenue" ? "Avenue" : "Named place";
}

export type DirectoryEntry = { name: string; kind: StreetKind; neighbourhoods: { slug: string; name: string }[] };

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** One entry per distinct name. A name listed under several neighbourhoods carries all of them. */
export const DIRECTORY: DirectoryEntry[] = (() => {
  const map = new Map<string, DirectoryEntry>();
  for (const n of NEIGHBOURHOODS) for (const street of n.streets) {
    const key = norm(street);
    const entry = map.get(key) ?? { name: street, kind: streetKind(street), neighbourhoods: [] };
    entry.neighbourhoods.push({ slug: n.slug, name: n.name });
    map.set(key, entry);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
})();

/** Entries matching a search text and an optional neighbourhood slug. */
export function searchDirectory(query: string, slug?: string): DirectoryEntry[] {
  const q = norm(query);
  return DIRECTORY.filter((e) => (!slug || e.neighbourhoods.some((n) => n.slug === slug)) && (!q || norm(e.name).includes(q)));
}

export const DIRECTORY_LINKS = [
  { label: "OpenStreetMap: Ikole-Ekiti", url: "https://www.openstreetmap.org/search?query=Ikole%20Ekiti%2C%20Nigeria" },
  { label: "Google Maps: Ikole-Ekiti", url: "https://www.google.com/maps/search/Ikole+Ekiti+Nigeria" },
  { label: "Nigeria Streets: Ikole", url: "https://nigeria-streets.openalfa.com/ikole" },
] as const;
