// A person's message as Markdown: their own words, so only the mentions they placed are chips (`mention-places.ts`);
// words that read `@Anna`, or a path in a code span, stay words. HTML shows as typed.

import type { UrlTransform } from "@earendil-works/elanor-markdown/core";
import {
	imageLinks,
	Markdown,
	type MarkdownComponents,
	type MarkdownFileReferenceProps,
	type MarkdownLinkProps,
	type MarkdownMentionProps,
	markdownComponents,
} from "@earendil-works/elanor-markdown/react";
import type { MentionWhere } from "@earendil-works/pi-roam/v1/mentions";
import {
	Children,
	type ComponentType,
	cloneElement,
	createContext,
	Fragment,
	isValidElement,
	type ReactNode,
	use,
	useCallback,
	useMemo,
} from "react";
import { textParts, useTranscriptLinks } from "./answer-markdown.tsx";
import type { ShownMention } from "./content.ts";
import { MentionChipView } from "./mention-chip.tsx";
import { markedAddress, markedRuns, markedWords, markMentions } from "./mention-places.ts";

/**
 * Draws `text` (a run of the said text from `at`) with its `mentions` as chips, opened from `where`. Its one element is
 * the Markdown's own: with another around it, Elanor's `Message.Text` keeps no room for the time beside the last line.
 */
export function SaidMarkdown(props: {
	readonly text: string;
	readonly at: number;
	readonly mentions: readonly ShownMention[];
	/** None outside a transcript: no place to open a chip from, so its mentions stay words. */
	readonly where: MentionWhere | undefined;
}) {
	const { text, at, mentions, where } = props;
	const marked = useMemo(
		() => markMentions(text, at, where === undefined ? NO_MENTIONS : mentions),
		[text, at, mentions, where],
	);
	const placed = useMemo<Placed>(() => ({ mentions: marked.mentions, where }), [marked, where]);
	const links = useTranscriptLinks();
	const urlTransform = useCallback<UrlTransform>(
		(...asked) => {
			const address = links(...asked);
			return address === null ? null : markedAddress(address, marked.mentions);
		},
		[links, marked],
	);
	return (
		<PlacedContext value={placed}>
			<Markdown breaks components={COMPONENTS} text={marked.text} urlTransform={urlTransform} />
		</PlacedContext>
	);
}

/** Draws `text` (a run of the said text from `at`) as written, with its `mentions` as chips. */
export function SaidWords(props: {
	readonly text: string;
	readonly at: number;
	readonly mentions: readonly ShownMention[];
	readonly where: MentionWhere;
}) {
	const marked = markMentions(props.text, props.at, props.mentions);
	return runsOf(marked.text, { mentions: marked.mentions, where: props.where });
}

const NO_MENTIONS: readonly ShownMention[] = [];

/** The mentions the markers around here stand for; without `where` they are drawn as their words. */
type Placed = { readonly mentions: readonly ShownMention[]; readonly where: MentionWhere | undefined };

const PlacedContext = createContext<Placed>({ mentions: NO_MENTIONS, where: undefined });

function usePlaced(children: ReactNode): ReactNode {
	return drawn(children, use(PlacedContext));
}

/** `children` with the markers in their text as chips. Elanor keeps the last two words in a span of their own. */
function drawn(children: ReactNode, placed: Placed): ReactNode {
	if (placed.mentions.length === 0) return children;
	return Children.map(children, (child) => {
		if (typeof child === "string") return runsOf(child, placed);
		if (isValidElement<{ readonly children?: ReactNode }>(child) && child.type === "span")
			return cloneElement(child, {}, drawn(child.props.children, placed));
		return child;
	});
}

function runsOf(text: string, { mentions, where }: Placed): ReactNode {
	return markedRuns(text, mentions).map((run, index) => (
		// biome-ignore lint/suspicious/noArrayIndexKey: a message's runs do not change.
		<Fragment key={index}>
			{typeof run === "string" ? (
				run
			) : where === undefined ? (
				`@${run.label}`
			) : (
				<MentionChipView
					label={run.label}
					outcome={run.outcome}
					place="transcript"
					subject={run.subject}
					type={run.type}
					where={where}
				/>
			)}
		</Fragment>
	));
}

/** `Part` with the markers in its own texts (its code, its formula, its title) as the mentions' words. */
function inWords<Props extends object>(Part: ComponentType<Props>): ComponentType<Props> {
	return function InWords(props: Props) {
		const { mentions } = use(PlacedContext);
		const words = Object.entries(props).map(([name, value]) => [
			name,
			typeof value === "string" ? markedWords(value, mentions) : value,
		]);
		// SAFETY: every prop is kept, a string as a string.
		return <Part {...(Object.fromEntries(words) as Props)} />;
	};
}

/** A web or mail address as Elanor's link, a local one as its words. A chip is a link too, so none stands in one. */
function SaidLink(props: MarkdownLinkProps) {
	const { mentions } = use(PlacedContext);
	const inLink = useMemo<Placed>(() => ({ mentions, where: undefined }), [mentions]);
	const words = <PlacedContext value={inLink}>{drawn(props.children, inLink)}</PlacedContext>;
	return props.target.kind === "web" ? <ElanorLink {...props}>{words}</ElanorLink> : words;
}

const ElanorLink = inWords(markdownComponents.link);

function TypedMention({ name }: MarkdownMentionProps) {
	return `@${name}`;
}

function TypedFileReference({ place, path }: MarkdownFileReferenceProps) {
	return `@${place}:${path}`;
}

/** A constant, so no block draws again for it. */
const COMPONENTS: Partial<MarkdownComponents> = {
	...imageLinks,
	...textParts(usePlaced),
	image: inWords(imageLinks.image),
	codeBlock: inWords(markdownComponents.codeBlock),
	inlineCode: inWords(markdownComponents.inlineCode),
	math: inWords(markdownComponents.math),
	diagram: inWords(markdownComponents.diagram),
	link: SaidLink,
	mention: inWords(TypedMention),
	fileReference: inWords(TypedFileReference),
};
