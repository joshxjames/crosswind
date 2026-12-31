// Third-party character models, imported by tools/asset-pipeline/
// characters.ts (`npm run assets:characters`, which needs the raw downloads
// under vendor/) and committed. The pipeline lists the committed files in
// the manifest and checks them; it does not rebuild them.
export const importedLicence =
  "CC0 1.0 Universal (public domain dedication), by Quaternius.";
export const importedSource =
  "https://quaternius.com/packs/universalbasecharacters.html and https://quaternius.com/packs/modularcharacteroutfitsfantasy.html, imported by tools/asset-pipeline/characters.ts";
export const imported = [
  {
    id: "character.ranger",
    name: "ranger",
    description:
      "Male ranger: tunic, hood, pauldron, bracers, belts, trousers and boots from Modular Character Outfits - Fantasy, with the head of the Universal Base Characters male body and its buzzed hair.",
  },
  {
    id: "character.rangerf",
    name: "rangerf",
    description:
      "Female ranger: tunic, hood, pauldrons, bracers, belt, trousers and boots from Modular Character Outfits - Fantasy, with the head of the Universal Base Characters female body and its short hair.",
  },
  {
    id: "character.peasant",
    name: "peasant",
    description:
      "Male peasant: shirt, waistcoat, trousers and shoes from Modular Character Outfits - Fantasy, with the head of the Universal Base Characters male body, parted hair and a beard.",
  },
  {
    id: "character.peasantf",
    name: "peasantf",
    description:
      "Female peasant: blouse, bodice, skirt and shoes from Modular Character Outfits - Fantasy, with the head of the Universal Base Characters female body, and long hair or buns.",
  },
] as const;
export const retargeting =
  " Retargeted from the source's 65-bone rig to the game's 17 bones and 30 finger bones, in the game's rest pose; textures downscaled to JPEG. Bare forearms and fingertips laid in by tools/asset-pipeline/skin.ts.";
