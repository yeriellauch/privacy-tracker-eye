// What you can do instead — one concrete, doable hint per kind of field.
// -----------------------------------------------------------------------------
// Only the kinds listed here get taped off. Names, genders, passwords,
// preferences and "other" fields are left alone on purpose: tape on every field
// would be ignored after a minute (and passwords are not what trackers want).

import type { DisclosureKind } from "../../shared/types";

export interface Advice {
  /** "Before you type …" */
  noun: string;
  /** One thing the user can actually do, in plain words. */
  tip: string;
}

export const ADVICE: Partial<Record<DisclosureKind, Advice>> = {
  email: {
    noun: "your e-mail address",
    tip: "Use an alias address (e.g. Firefox Relay, iCloud Hide My Email, or a spare inbox). Then this sign-up cannot be linked to your other accounts.",
  },
  phone: {
    noun: "your phone number",
    tip: "A phone number stays with you for years and links your accounts together. Leave it out unless you really need text messages from this site.",
  },
  birthday: {
    noun: "your date of birth",
    tip: "Sites rarely need your exact birthday. If it is only for a voucher, you can leave it empty.",
  },
  address: {
    noun: "your address",
    tip: "Only give your home address when something is actually shipped to you.",
  },
  "account-link": {
    noun: "linking an account",
    tip: "Connecting accounts lets both companies merge what they know about you. Leave it unticked.",
  },
  payment: {
    noun: "your card details",
    tip: "Pay through a wallet (Apple Pay, Google Pay, TWINT) so the shop never sees your card number.",
  },
  identifier: {
    noun: "an ID number",
    tip: "Ask why an ID number is needed. A normal shop almost never needs it.",
  },
};

/** Typing in *somebody else's* data is a different decision. */
export const FRIEND_PATTERN = /friend|freund|ami\b|someone|referr|invite|einlad/i;

export const FRIEND_ADVICE: Advice = {
  noun: "someone else's e-mail address",
  tip: "Your friend never agreed to be tracked here. Ask them first, or leave it empty.",
};
