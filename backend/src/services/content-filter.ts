const profanityPattern = /\b(?:asshole|bitch|cunt|fuck(?:er|ing|ed)?|motherfucker|shit(?:ty|ting)?)\b/i;
const spamPattern = /\b(?:guaranteed returns|double your money|claim your prize|act now or lose)\b/i;
const repeatedPhrasePattern = /(.{3,40}?)(?:\s+\1){3,}/i;

export function detectContentFlags(text: string): string[] {
  const reasons: string[] = [];
  const linkCount = text.match(/https?:\/\/|www\./gi)?.length ?? 0;
  if (linkCount > 2) reasons.push("many_links");
  if (profanityPattern.test(text)) reasons.push("profanity");
  if (spamPattern.test(text)) reasons.push("spam_phrase");
  if (repeatedPhrasePattern.test(text)) reasons.push("repeated_text");
  return reasons;
}

export function countLinks(text: string): number {
  return text.match(/https?:\/\/|www\./gi)?.length ?? 0;
}

export function isNewAccount(createdAt: string, now = Date.now()): boolean {
  return now - Date.parse(createdAt) < 24 * 60 * 60 * 1000;
}
