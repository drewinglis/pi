// A person's message as Markdown (`said-markdown.tsx`) in Chromium (`transcript-page.tsx`: the probe's page, its
// conversation written through Durable; Leo among the session's people): its blocks and inline marks drawn, its line
// breaks kept, HTML as typed; a mention's chip at its stored place inside them, its words where no chip may stand (code,
// a link); words that read as a mention, and a path in a code span, never a chip.

// roam-test: plugins test/plugins/transcript-probe test/plugins/transcript-answer

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { PartyMention } from "@earendil-works/pi-roam/v1/mentions";
import type { SendPart } from "@earendil-works/pi-roam/v1/sessions";
import { waitFor } from "@testing-library/dom";
import { written } from "../../../test/coding-page.tsx";
import { sent, transcriptPage } from "./transcript-page.tsx";

const CHIP = `[data-mention-type="${PartyMention.name}"]`;

/** The message the reader sends, `parts` of it with Leo's mention, once drawn. */
async function said(parts: (leo: SendPart) => readonly SendPart[]): Promise<HTMLElement> {
	const { page, session, reader, show, person } = await transcriptPage(
		{ name: "Deploy fix" },
		async ({ role, someone }, session) => {
			const person = await someone("Leo");
			await role(session, "editor", { person });
			return { person };
		},
	);
	const leo = { kind: "mention", type: PartyMention.name, subject: { kind: "person", person }, label: "Leo" } as const;
	const writes = await written(page, session);
	await writes.input({ author: reader, ...sent(parts(leo)) }, context);
	show();
	const row = await waitFor(() => {
		const found = document.querySelector<HTMLElement>('[data-transcript-user="own"]');
		assert.ok(found !== null, "the message drawn");
		return found;
	});
	await page.loaded();
	return row;
}

/** The text of every element of `row` that `selector` matches, in order. */
const texts = (row: HTMLElement, selector: string) =>
	[...row.querySelectorAll(selector)].map((element) => element.textContent);

describe("a person's message as Markdown", () => {
	it("draws its blocks and inline marks, and keeps its line breaks", async () => {
		const row = await said(() => [
			"## Plan\n**bold** and `code`\nnext line\n\n- one\n- two\n\n```ts\nconst a = 1;\n```",
		]);
		assert.deepEqual(
			{
				heading: texts(row, "h3"),
				bold: texts(row, "strong"),
				code: texts(row, "p code"),
				breaks: row.querySelectorAll("p br").length,
				items: texts(row, "li"),
				block: texts(row, "pre code"),
			},
			{
				heading: ["Plan"],
				bold: ["bold"],
				code: ["code"],
				breaks: 1,
				items: ["one", "two"],
				block: ["const a = 1;"],
			},
		);
	});

	it("shows HTML as typed", async () => {
		const typed = "<details>hi</details> <!-- note --> a < b";
		const row = await said(() => [typed]);
		assert.deepEqual(texts(row, "p"), [typed]);
		assert.ok(row.querySelector("details") === null);
	});

	it("shows a line Markdown reads as a link definition as typed, also in a list, a quote and code", async () => {
		const row = await said((leo) => [
			"[error]: timeout\n[docs]: https://example.com/a\n\n[",
			leo,
			"]: hi\n\n- [warn]: slow\n\n> [^1]: note\n\n```\n[code]: as is\n```",
		]);
		assert.deepEqual(
			{
				paragraphs: texts(row, "p").map((text) => text?.trim()),
				item: texts(row, "li"),
				quote: texts(row, "blockquote").map((text) => text?.trim()),
				block: texts(row, "pre code"),
				links: [...row.querySelectorAll("a[href^='https:']")].map((link) => link.getAttribute("href")),
				chips: row.querySelectorAll(CHIP).length,
			},
			{
				paragraphs: ["[error]: timeout[docs]: https://example.com/a", "[@Leo]: hi"],
				item: ["[warn]: slow"],
				quote: ["[^1]: note"],
				block: ["[code]: as is"],
				links: ["https://example.com/a"],
				chips: 1,
			},
		);
		assert.doesNotMatch(row.textContent ?? "", /[\uFDD0-\uFDD2]/);
	});

	it("draws a mention's chip at its stored place inside a mark, a list and a table, the same words typed as words", async () => {
		const row = await said((leo) => [
			"@Leo typed, **",
			leo,
			" placed**\n\n- ask ",
			leo,
			"\n\n| who |\n| --- |\n| ",
			leo,
			" |",
		]);
		assert.deepEqual(
			["strong", "li", "td"].map((part) => row.querySelectorAll(`${part} ${CHIP}`).length),
			[1, 1, 1],
		);
		assert.equal(row.querySelectorAll(CHIP).length, 3, "none for the words typed");
		assert.deepEqual(texts(row, "p").slice(0, 1), ["@Leo typed, @Leo placed"]);
	});

	it("draws a mention as its words where no chip may stand: code, and a link's words and address", async () => {
		const row = await said((leo) => [
			"`run ",
			leo,
			"` [see ",
			leo,
			"](https://example.com/",
			leo,
			")\n\n```\nfor ",
			leo,
			"\n```",
		]);
		assert.deepEqual(
			{
				code: texts(row, "p code"),
				link: [...row.querySelectorAll("a")].map((link) => [link.textContent, link.href]),
				block: texts(row, "pre code"),
				chips: row.querySelectorAll(CHIP).length,
			},
			{
				code: ["run @Leo"],
				link: [["see @Leo", "https://example.com/@Leo"]],
				block: ["for @Leo"],
				chips: 0,
			},
		);
	});

	it("keeps a path in a code span as code", async () => {
		const row = await said(() => ["look at `/etc/hosts`"]);
		assert.deepEqual(texts(row, "p code"), ["/etc/hosts"]);
		assert.ok(row.querySelector("[data-mention-type]") === null);
	});
});
