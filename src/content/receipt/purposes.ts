// What a tracker category is typically used for, in words a grandparent gets.
// -----------------------------------------------------------------------------
// The extension knows which *category* each tracking company was observed under
// (from the bundled Disconnect/Ghostery list). It does not know what a company
// actually does with a given entry, so the receipt says what companies of that
// kind *typically* do — and labels it that way.

import type { DisclosureKind, TrackerCategory } from "../../shared/types";

export const PURPOSE: Record<TrackerCategory, string> = {
  advertising: "build an ad profile of you and follow you to other sites",
  analytics: "record what you do on this site, click by click",
  social: "link this visit to your social-media profile",
  fingerprinting: "recognise your device again, even without cookies",
  cryptomining: "use your computer's power to mine cryptocurrency",
  content: "serve parts of the page — and log who asked for them",
  essential: "manage tags and consent, and pass data on to others",
  unknown: "purpose unknown",
};

/** Most invasive first, so the receipt lists the worst purposes on top. */
export const CATEGORY_ORDER: TrackerCategory[] = [
  "advertising",
  "fingerprinting",
  "social",
  "analytics",
  "cryptomining",
  "essential",
  "content",
  "unknown",
];

/** Fallback item name when a field has no usable visible label. */
export const KIND_NAME: Record<DisclosureKind, string> = {
  name: "Name",
  email: "E-mail address",
  phone: "Phone number",
  address: "Address",
  birthday: "Date of birth",
  gender: "Gender",
  password: "Password",
  payment: "Payment details",
  identifier: "ID number",
  "account-link": "Linked account",
  preferences: "Preference",
  other: "Other entry",
};
