// Neighbourhoods of Ikole-Ekiti and their street names.
//
// SOURCE: "Ikole-Ekiti Street & Road Directory", a document supplied by the project owner (December 2026). The document
// says it is a preliminary compilation: not an official, verified or complete register, and some names may be alternate
// spellings or duplicates. It gives NO positions. The centre of each neighbourhood below, and which game street carries
// which name, are therefore placeholders chosen by us; they must be replaced once real positions are known.
// "Abebi Road" is listed under three neighbourhoods in the source: it is used once here, under the first.

export type Neighbourhood = {
  name: string;
  /** Where the neighbourhood is centred in the game (placeholder). Every point of the town belongs to its nearest centre. */
  x: number;
  z: number;
  streets: string[];
};

export const NEIGHBOURHOODS: Neighbourhood[] = [
  { name: "Omodowa", x: -90, z: 40, streets: [
    "Abe Compound", "Abebi Road", "Aber Street", "Abraham/Abe Avenue", "Alea Street", "Bolorunduro Street", "Eluyo Street", "Ijomun Street",
    "Ikole Extension", "Iyinmi Street", "Ogbonragaja Street", "Ogundana Close", "Old Lodi Street", "Old Methodist Church Avenue"] },
  { name: "Usin", x: -30, z: 300, streets: ["Ifaki Road", "Ijemo", "Isalu", "Itano", "St. Mary Girls area", "Secondary School Road"] },
  { name: "Ilotin", x: 200, z: -40, streets: [
    "Alakara Street", "Aloke Street", "Arigidi Street", "Ilaro Street", "Ilore Street", "Ita Asope Road", "Iwaro Road", "Iworo Street",
    "Odo Ile Street", "Ogbontitun Street", "Omi Omo Street"] },
  { name: "Oke Iru", x: -250, z: -60, streets: ["Ipebi Street", "Ara Road", "Oke Alede Street", "Odo Ila Street", "Adebayo Avenue"] },
  { name: "Ikoyi Ikoro", x: -150, z: 200, streets: [
    "Aduralere Street", "Aofin Street", "Fagbesa Street", "Ijisu", "Iledin Street", "Ilogbo Street", "Iloye Street", "Inisemo Odo Street",
    "Inisemo Street", "Iteta Street", "Kolawole Street", "Mercy Street", "Obadare Street", "Odi-Olowo Street", "Ogundana Street", "St. James Street", "Umoo Street"] },
  { name: "Idemo", x: 150, z: 130, streets: [
    "Akinsale Road", "Eti Esokosakin Street", "Eti Urje Street", "Ijesha-Isu Road", "Ilesa Kole Street", "Iloda Street", "Iroko Aboripete Street",
    "Isunrin Street", "Odo Isunrin Street", "Oguntuase Close", "Oke Idemo Street"] },
  // Odo Ara is named on the map (north of the centre) but is not in the directory, so it has no street names.
  { name: "Odo Ara", x: 34, z: -272, streets: [] },
];
