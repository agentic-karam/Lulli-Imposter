/** Dealt by join order, so nothing here can hint at who the imposter is. */
const AVATARS = ["🦌", "🐧", "🍪", "🎅", "⛄", "🦉", "🐻", "🧦", "🥕", "🎁", "🦃", "🍬", "🐿️", "🛷", "🧣", "🍩", "🦊", "🥸", "🐸", "🌶️"];
const TITLES = [
  "Chief cookie thief",
  "Suspiciously quiet",
  "Here for the samosas",
  "Lies on their CV",
  "Regifted your gift",
  "Has practised this face",
  "Blames the dog",
  "Laughs when nervous",
  "Ate Santa's snacks",
  "Definitely fine",
  "Trust issues: yes",
  "Peeked at the presents",
  "Says 'trust me' a lot",
  "Left the group chat",
  "Never pays back $5",
  "Too calm, honestly",
];
export const QUIPS = [
  "Act natural. More natural than that.",
  "Whoever says “um” first is guilty. Not a rule, just a feeling.",
  "Don't make your clue too good. The imposter has ears.",
  "Point fingers. Politely. It's Christmas.",
  "If someone's clue is “it's nice”, look into it.",
  "Eye contact is free. Use it as a weapon.",
];

export const avatarAt = (seat: number) => AVATARS[Math.max(0, seat) % AVATARS.length];
export const titleAt = (seat: number) => TITLES[Math.max(0, seat) % TITLES.length];
