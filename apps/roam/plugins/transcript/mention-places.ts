// A person's message as Markdown keeps its mentions at their stored places: each stands in the text as a marker the
// parser reads as a plain word, and what is drawn from the parsed text gets the mention back.

import type { ShownMention } from "./content.ts";

// Noncharacters: Unicode keeps them for a program's own use, and Markdown gives them no meaning.
const OPEN = "\uFDD0";
const CLOSE = "\uFDD1";
const UNDEFINED = "\uFDD2";
const TYPED = /[\uFDD0-\uFDD2]/g;
const MARKER = /\uFDD0(\d+)\uFDD1/;
/** A marker as an address holds it, percent-encoded. */
const ENCODED = /%EF%B7%90(\d+)%EF%B7%91/g;

/** A link definition's label, up to its colon: at a line's start, also in a quote or a list item. */
const DEFINITION = /^((?:[ \t>*+-]|\d+[.)])*\[(?:\\[\s\S]|[^\\[\]])+\]):/gm;

/** A text to parse and the mentions its markers stand for, by their number. */
export type MarkedText = { readonly text: string; readonly mentions: readonly ShownMention[] };

/**
 * `text` (a run of the said text from `at`) with a marker for each mention whose words lie in it. A mention whose
 * stored place no longer holds its words (`@<label>`) stays words.
 */
export function markMentions(text: string, at: number, mentions: readonly ShownMention[]): MarkedText {
	const placed: ShownMention[] = [];
	let marked = "";
	let from = 0;
	// Same length, so the stored places hold: a marker's characters in the message are never read as a mention.
	const said = text.replace(TYPED, "\uFFFD");
	for (const mention of mentions) {
		const start = mention.at - at;
		const end = mention.end - at;
		if (start < from || end > text.length || text.slice(start, end) !== `@${mention.label}`) continue;
		marked += `${said.slice(from, start)}${OPEN}${placed.length}${CLOSE}`;
		placed.push(mention);
		from = end;
	}
	return { text: marked + said.slice(from), mentions: placed };
}

/**
 * `text` with no link definition for the parser to find: it draws none, so a line like `[error]: timeout` would be
 * missing from the message.
 */
export function withoutDefinitions(text: string): string {
	return text.replace(DEFINITION, `$1${UNDEFINED}:`);
}

/** `text` in its words and mentions, in order. */
export function markedRuns(text: string, mentions: readonly ShownMention[]): (string | ShownMention)[] {
	// `split` with a capturing group: words at even places, a mention's number at odd ones.
	return text
		.replaceAll(UNDEFINED, "")
		.split(MARKER)
		.map((piece, index) => (index % 2 === 1 ? mentions[Number(piece)]! : piece))
		.filter((run) => run !== "");
}

/** `text` with each marker as its mention's words. */
export function markedWords(text: string, mentions: readonly ShownMention[]): string {
	return markedRuns(text, mentions)
		.map((run) => (typeof run === "string" ? run : `@${run.label}`))
		.join("");
}

/** `address` with each marker as its mention's words, encoded as an address holds them. */
export function markedAddress(address: string, mentions: readonly ShownMention[]): string {
	return address.replace(ENCODED, (_marker, index: string) => encodeURI(`@${mentions[Number(index)]!.label}`));
}
