// The whisky types a whisky can be, in the order the forms and guide show them.
// Add a new type here: the forms, validation and definitions all follow. The label is
// what is stored, in the whisky's `grain` field, so don't rename existing ones.

export const whiskyTypes = [
  {
    label: "Single malt",
    description:
      "Made at one distillery using entirely malted barley, traditionally distilled in pot stills.",
  },
  {
    label: "Single grain",
    description:
      "Made at one distillery using grains or production methods that fall outside the single malt definition. Can still be made entirely from malted barley.",
  },
  {
    label: "Single pot still",
    description:
      "A traditional Irish style combining malted and unmalted barley, distilled in pot stills at one distillery.",
  },
  {
    label: "Blended malt",
    description:
      "A combination of single malt whiskies from two or more distilleries.",
  },
  {
    label: "Blended grain",
    description:
      "A combination of single grain whiskies from two or more distilleries.",
  },
  {
    label: "Blend",
    description:
      "A combination of different whisky styles, typically malt and grain whiskies.",
  },
  {
    label: "Bourbon",
    description:
      "American whiskey made from at least 51% corn and matured in new charred oak barrels.",
  },
  {
    label: "Rye",
    description:
      "Whisky characterised by the use of rye grain. American rye whiskey must contain at least 51% rye, although requirements vary internationally.",
  },
  {
    label: "Corn",
    description:
      "A predominantly maize-based whisky identified as a corn whisky by its producer. American corn whiskey requires at least 80% corn and has specific maturation rules.",
  },
  {
    label: "Tennessee whiskey",
    description:
      "An American whiskey made and matured in Tennessee to bourbon-style requirements, typically mellowed through maple charcoal before ageing.",
  },
] as const;

export type WhiskyType = (typeof whiskyTypes)[number]["label"];

export const whiskyTypeLabels: WhiskyType[] = whiskyTypes.map(
  (type) => type.label,
);

// Undefined for a stored value that isn't one of the types above
export function describeWhiskyType(value: string | null): string | undefined {
  return whiskyTypes.find((type) => type.label === value)?.description;
}

export function validateWhiskyType(value: string | null): string | null {
  return describeWhiskyType(value) ? null : "Select a valid whisky type.";
}
