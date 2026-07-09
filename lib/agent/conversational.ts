/**
 * Conversational handling — greetings, thanks, and "how are you" small talk.
 *
 * Without this, a greeting falls through the routing waterfall and, when a
 * lookup session is open, gets answered with a session summary ("You're on
 * 185.220.101.42…"). A CTI assistant should just say hi back and offer to help.
 */

const GREETING_RE =
  /^(hi|hey|hello|heya|hiya|yo|howdy|good (morning|afternoon|evening)|greetings|sup|what'?s up)( there| again| team| everyone| all| folks| y'?all)?[\s!.,:)]*$/i;

const THANKS_RE = /^(thanks|thank you|thx|ty|much appreciated|appreciate it|cheers|nice|great|awesome|perfect|cool)\b[\s!.,]*$/i;

const DECLINE_RE =
  /^(?:no(?:,)?\s*(?:thank(?:s| you)|thx|ty)|nah|nope|not now|not right now|i'?m good|i'?m all set|that'?s (?:ok|okay|fine|all)|pass|skip(?: that)?|maybe later)\b[\s!.,]*$/i;

const HOW_ARE_YOU_RE =
  /^(how are you|how'?s it going|how do you do|you good|how are things|hru)\b[\s?!.,]*$/i;

const BYE_RE = /^(bye|goodbye|see ya|see you|later|that'?s all|i'?m done|done for now)\b[\s!.,]*$/i;

export type SmallTalkKind = "greeting" | "thanks" | "decline" | "how_are_you" | "farewell";

export function detectSmallTalk(question: string): SmallTalkKind | null {
  const trimmed = question.trim();
  // Only short standalone utterances — never swallow a real question that
  // happens to open with "hi, can you look up…".
  if (trimmed.length > 40) return null;
  if (GREETING_RE.test(trimmed)) return "greeting";
  if (HOW_ARE_YOU_RE.test(trimmed)) return "how_are_you";
  if (DECLINE_RE.test(trimmed)) return "decline";
  if (THANKS_RE.test(trimmed)) return "thanks";
  if (BYE_RE.test(trimmed)) return "farewell";
  return null;
}

/**
 * Warm, brief reply that stays in the CTI-assistant lane. Surface-aware so the
 * offered next steps match where the analyst is.
 */
export function formatSmallTalkReply(kind: SmallTalkKind, surface: string): string {
  const isLookup = surface === "analyst_ide";
  const capabilities = isLookup
    ? "Drop an IP, domain, URL, or hash to research it, or ask me about a threat actor, CVE, or malware family."
    : "Ask me about your indicators, a threat actor or CVE, or tell me what you want to investigate.";

  switch (kind) {
    case "greeting":
      return `Hey — I'm your threat-intel research assistant. ${capabilities}`;
    case "how_are_you":
      return `Doing well and ready to dig in. ${capabilities}`;
    case "thanks":
      return "Anytime. Want me to keep going — pull related infrastructure, check public reporting, or move to the next indicator?";
    case "decline":
      return "Understood — I'll stay on standby. Ask whenever you want to dig into another IOC or topic.";
    case "farewell":
      return "Sounds good. I'll be here when you need the next lookup.";
  }
}
