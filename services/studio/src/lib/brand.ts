import brand from "../../../../contracts/brand.json";

/** The product name, tagline and meaning come only from contracts/brand.json. */
export const BRAND = brand as { name: string; badge: string; tagline: string; meaning: string };
