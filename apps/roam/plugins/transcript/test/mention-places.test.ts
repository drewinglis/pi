// A message's mentions through Markdown (`mention-places.ts`): each one's marker at its stored place, and the words,
// the runs and the addresses read back from marked text.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PartyMention } from "@earendil-works/pi-roam/v1/mentions";
import type { ShownMention } from "../content.ts";
import { markedAddress, markedRuns, markedWords, markMentions, withoutDefinitions } from "../mention-places.ts";

/** A mention of `label` at the `nth` place its words stand in `text`. */
function placed(text: string, label: string, nth = 0): ShownMention {
	let at = -1;
	for (let i = 0; i <= nth; i += 1) at = text.indexOf(`@${label}`, at + 1);
	return {
		type: PartyMention.name,
		subject: { kind: "person", person: label },
		label,
		at,
		end: at + label.length + 1,
	} as unknown as ShownMention;
}

describe("a message's mentions through Markdown", () => {
	it("are found at their stored places only: the same words typed stay words", () => {
		const text = "@Leo typed, @Leo placed";
		const leo = placed(text, "Leo", 1);
		const marked = markMentions(text, 0, [leo]);
		assert.deepEqual(markedRuns(marked.text, marked.mentions), ["@Leo typed, ", leo, " placed"]);
	});

	it("are placed in a run of the message by where the run starts", () => {
		const text = "> quoted\n\nask @Leo";
		const leo = placed(text, "Leo");
		const marked = markMentions("ask @Leo", 10, [leo]);
		assert.deepEqual(markedRuns(marked.text, marked.mentions), ["ask ", leo]);
	});

	it("stay words where their place no longer holds them", () => {
		const leo = placed("ask @Leo", "Leo");
		assert.deepEqual(markMentions("ask @Mia", 0, [leo]), { text: "ask @Mia", mentions: [] });
	});

	it("keep Markdown's characters in a label out of the parser, and read back whole", () => {
		const text = "see @__init__.py and `@a*b*`";
		const mentions = [placed(text, "__init__.py"), placed(text, "a*b*")];
		const marked = markMentions(text, 0, mentions);
		assert.doesNotMatch(marked.text, /[_*]/);
		assert.equal(markedWords(marked.text, marked.mentions), text);
	});

	it("are never read from a marker's characters in the message", () => {
		const text = "\uFDD00\uFDD1 @Leo";
		const leo = placed(text, "Leo");
		const marked = markMentions(text, 0, [leo]);
		assert.deepEqual(markedRuns(marked.text, marked.mentions), ["\uFFFD0\uFFFD ", leo]);
	});

	it("leave a link definition's marker out of what is read back", () => {
		const text = "[error]: timeout";
		const kept = withoutDefinitions(text);
		assert.notEqual(kept, text);
		assert.deepEqual(markedRuns(kept, []), [text]);
	});

	it("are their words in an address", () => {
		const text = "https://example.com/@Mia Rose";
		const marked = markMentions(text, 0, [placed(text, "Mia Rose")]);
		assert.equal(markedAddress(new URL(marked.text).href, marked.mentions), "https://example.com/@Mia%20Rose");
	});
});
