// ─── Constants ──────────────────────────────────────────────────────────────
export const SEPARATOR = '::';
export const META_PREFIX = 'fc_';

// Meta property keys stored on each flashcard line item
export const META = {
	due:            META_PREFIX + 'due',
	stability:      META_PREFIX + 'stability',
	difficulty:     META_PREFIX + 'difficulty',
	reps:           META_PREFIX + 'reps',
	lapses:         META_PREFIX + 'lapses',
	state:          META_PREFIX + 'state',
	last_review:    META_PREFIX + 'last_review',
	elapsed_days:   META_PREFIX + 'elapsed_days',
	scheduled_days: META_PREFIX + 'scheduled_days',
	learning_steps: META_PREFIX + 'learning_steps',
};

// ─── Helpers ────────────────────────────────────────────────────────────────

/**
 * Extract plain text from line item segments.
 * @param {PluginLineItemSegment[]} segments
 * @returns {string}
 */
export function segmentsToText(segments) {
	if (!segments || !segments.length) return '';
	return segments.map(s => s.text || '').join('');
}

/**
 * Recursively gather text from a line item's children.
 * Returns an array of { text, depth } objects preserving nesting.
 * @param {PluginLineItem} lineItem
 * @param {number} depth
 * @returns {{ text: string, depth: number }[]}
 */
export function gatherChildrenText(lineItem, depth = 0) {
	const lines = [];
	for (const child of (lineItem.children || [])) {
		const text = segmentsToText(child.segments).trim();
		if (text) {
			lines.push({ text, depth });
		}
		lines.push(...gatherChildrenText(child, depth + 1));
	}
	return lines;
}

/**
 * Try to parse a flashcard from a line item's text.
 * Children of the line item are gathered as additional answer content.
 * Returns { question, answer, answerLines } or null.
 * @param {PluginLineItem} lineItem
 * @returns {{ question: string, answer: string, answerLines: { text: string, depth: number, inline?: boolean }[] } | null}
 */
export function parseFlashcard(lineItem) {
	const text = segmentsToText(lineItem.segments);
	const idx = text.indexOf(SEPARATOR);
	if (idx === -1) return null;

	const question = text.slice(0, idx).trim();
	const inlineAnswer = text.slice(idx + SEPARATOR.length).trim();

	// Gather children as additional answer lines
	const childLines = gatherChildrenText(lineItem);

	// Build answerLines: inline answer at depth 0 (flagged), then children
	const answerLines = [];
	if (inlineAnswer) {
		answerLines.push({ text: inlineAnswer, depth: 0, inline: true });
	}
	answerLines.push(...childLines);

	// Need a question and at least some answer content
	if (!question || answerLines.length === 0) return null;

	// Flat answer string for dashboard / backward compat
	const answer = answerLines.map(l => l.text).join('\n');

	return { question, answer, answerLines };
}

/**
 * Check whether a line item is nested under another line that contains the
 * `::` separator (i.e. it is a descendant of a flashcard line and should not
 * be treated as its own card).
 * @param {PluginLineItem} lineItem
 * @param {Map<string, PluginLineItem>} byGuid - map of guid → lineItem for the same record
 * @returns {boolean}
 */
export function isNestedUnderSeparator(lineItem, byGuid) {
	let current = lineItem;
	while (current.parent_guid) {
		const parent = byGuid.get(current.parent_guid);
		if (!parent) break;
		if (segmentsToText(parent.segments).includes(SEPARATOR)) return true;
		current = parent;
	}
	return false;
}

/**
 * Check whether a line item already has FSRS metadata.
 * @param {PluginLineItem} lineItem
 * @returns {boolean}
 */
export function hasCardMeta(lineItem) {
	return lineItem.props && lineItem.props[META.due] != null;
}

/**
 * Build the ancestor breadcrumb for a flashcard line item.
 * Returns an array of ancestor text strings from root (top-level) down to
 * the immediate parent of the given line item. Does NOT include the line item itself.
 * @param {PluginLineItem} lineItem - the flashcard line item
 * @param {PluginLineItem[]} allLineItems - all line items from the same record
 * @returns {string[]}
 */
export function buildAncestorBreadcrumb(lineItem, allLineItems) {
	const byGuid = new Map();
	for (const li of allLineItems) {
		byGuid.set(li.guid, li);
	}

	const ancestors = [];
	let current = lineItem;
	while (current.parent_guid) {
		const parent = byGuid.get(current.parent_guid);
		if (!parent) break;
		const text = segmentsToText(parent.segments).trim();
		if (text) ancestors.unshift(text);
		current = parent;
	}
	return ancestors;
}

/**
 * Truncate a string to a maximum length, appending "…" if needed.
 * @param {string} str
 * @param {number} max
 * @returns {string}
 */
export function truncateStr(str, max) {
	if (str.length <= max) return str;
	if (max <= 1) return '…';
	return str.slice(0, max - 1).trimEnd() + '…';
}

/**
 * Build truncated breadcrumb parts (note name + ancestor crumbs) that fit
 * within a character budget.
 * @param {string} noteName
 * @param {string[]} ancestors
 * @param {number} [budget=90]
 * @returns {{ noteName: string, crumbs: string[] }}
 */
export function truncateBreadcrumbs(noteName, ancestors, budget) {
	if (budget == null) budget = 90;
	// separator " > " costs 3 chars each
	const sepCost = (ancestors.length > 0 ? ancestors.length : 0) * 3;
	const available = Math.max(10, budget - sepCost);

	if (ancestors.length === 0) {
		return { noteName: truncateStr(noteName, available), crumbs: [] };
	}

	// Give note name ~30% of budget, rest shared among ancestors
	const noteMax = Math.max(8, Math.floor(available * 0.3));
	const truncatedNote = truncateStr(noteName, noteMax);
	const remaining = available - truncatedNote.length;
	const perCrumb = Math.max(6, Math.floor(remaining / ancestors.length));

	const crumbs = ancestors.map(a => truncateStr(a, perCrumb));
	return { noteName: truncatedNote, crumbs };
}

/**
 * Reconstruct an FSRS Card object from line item meta properties.
 * @param {PluginLineItem} lineItem
 * @returns {import('ts-fsrs').Card}
 */
export function metaToCard(lineItem) {
	const p = lineItem.props || {};
	return {
		due:            new Date(p[META.due]),
		stability:      Number(p[META.stability])      || 0,
		difficulty:     Number(p[META.difficulty])      || 0,
		elapsed_days:   Number(p[META.elapsed_days])    || 0,
		scheduled_days: Number(p[META.scheduled_days])  || 0,
		reps:           Number(p[META.reps])            || 0,
		lapses:         Number(p[META.lapses])          || 0,
		learning_steps: Number(p[META.learning_steps])  || 0,
		state:          Number(p[META.state])           || 0,
		last_review:    p[META.last_review] ? new Date(p[META.last_review]) : undefined,
	};
}

/**
 * Build the meta properties object from an FSRS Card (without persisting).
 * This is the pure, testable counterpart of cardToMeta.
 * @param {import('ts-fsrs').Card} card
 * @returns {Record<string, any>}
 */
export function cardToMetaProps(card) {
	return {
		[META.due]:            card.due.toISOString(),
		[META.stability]:      card.stability,
		[META.difficulty]:     card.difficulty,
		[META.elapsed_days]:   card.elapsed_days,
		[META.scheduled_days]: card.scheduled_days,
		[META.reps]:           card.reps,
		[META.lapses]:         card.lapses,
		[META.learning_steps]: card.learning_steps,
		[META.state]:          card.state,
		[META.last_review]:    card.last_review ? card.last_review.toISOString() : null,
	};
}

/**
 * Format a scheduled interval for display.
 * @param {import('ts-fsrs').Card} card
 * @returns {string}
 */
export function formatInterval(card) {
	const days = card.scheduled_days;
	if (days < 1) {
		// Compute from due and last_review (learning steps, minutes)
		if (card.last_review) {
			const mins = Math.round((card.due.getTime() - card.last_review.getTime()) / 60000);
			if (mins < 1) return '< 1m';
			if (mins < 60) return `${mins}m`;
			const hrs = Math.round(mins / 60);
			return `${hrs}h`;
		}
		return '< 1d';
	}
	if (days === 1) return '1d';
	if (days < 30) return `${days}d`;
	if (days < 365) {
		const months = Math.round(days / 30);
		return `${months}mo`;
	}
	const years = +(days / 365).toFixed(1);
	return `${years}y`;
}

/**
 * Format a date as "Mon DD, YYYY" (e.g. "Feb 10, 2026").
 * @param {Date} date
 * @returns {string}
 */
export function formatDueDate(date) {
	return date.toLocaleDateString('en-US', {
		month: 'short',
		day: 'numeric',
		year: 'numeric',
	});
}

/**
 * Format a date as "Day Mon DD, YYYY HH:MM" 24hr (e.g. "Tue Feb 10, 2026 16:00").
 * @param {Date} date
 * @returns {string}
 */
export function formatLastPracticed(date) {
	const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
	const monthDay = date.toLocaleDateString('en-US', {
		month: 'short',
		day: 'numeric',
		year: 'numeric',
	});
	const time = date.toLocaleTimeString('en-US', {
		hour: '2-digit',
		minute: '2-digit',
		hour12: false,
	});
	return `${dayName} ${monthDay} ${time}`;
}
// ─── Categories ─────────────────────────────────────────────────────────────

/** Meta property holding a card's categories (a JSON array of names). */
export const CATEGORIES_KEY = META_PREFIX + 'categories';

/** Longest allowed category name. */
export const CATEGORY_MAX_LENGTH = 40;

/** Colours for category pills; a category always gets the same one. */
export const CATEGORY_COLORS = [
	'#e5484d', // red
	'#e8772e', // orange
	'#c7930a', // amber
	'#3fa564', // green
	'#12a594', // teal
	'#3e8ed0', // blue
	'#7c66dc', // violet
	'#d6409f', // pink
];

/**
 * Clean up a category name: collapse whitespace, trim, cap the length.
 * @param {unknown} name
 * @returns {string} the cleaned name, or '' when nothing is left
 */
export function normalizeCategory(name) {
	if (typeof name !== 'string') return '';
	return name.replace(/\s+/g, ' ').trim().slice(0, CATEGORY_MAX_LENGTH).trim();
}

/**
 * Normalize a list of names and drop empty and duplicate ones
 * (case-insensitive; the first spelling wins).
 * @param {unknown[]} list
 * @returns {string[]}
 */
export function uniqueCategories(list) {
	const out = [];
	const seen = new Set();
	for (const raw of list || []) {
		const name = normalizeCategory(raw);
		const key = name.toLowerCase();
		if (!name || seen.has(key)) continue;
		seen.add(key);
		out.push(name);
	}
	return out;
}

/**
 * Read the categories stored on a line item.
 * @param {PluginLineItem} lineItem
 * @returns {string[]}
 */
export function getCategories(lineItem) {
	const raw = lineItem && lineItem.props ? lineItem.props[CATEGORIES_KEY] : null;
	if (raw == null || raw === '') return [];
	let list;
	try {
		list = typeof raw === 'string' ? JSON.parse(raw) : raw;
	} catch {
		return [];
	}
	return Array.isArray(list) ? uniqueCategories(list) : [];
}

/**
 * Value to store in the categories meta property.
 * @param {string[]} list
 * @returns {string|null} JSON string, or null (deletes the property) when empty
 */
export function serializeCategories(list) {
	const clean = uniqueCategories(list);
	return clean.length ? JSON.stringify(clean) : null;
}

/**
 * Whether a list contains a category (case-insensitive).
 * @param {string[]} list
 * @param {string} name
 * @returns {boolean}
 */
export function hasCategory(list, name) {
	const key = normalizeCategory(name).toLowerCase();
	return !!key && (list || []).some(c => c.toLowerCase() === key);
}

/**
 * Return a new list with the category added (no-op when already present).
 * @param {string[]} list
 * @param {string} name
 * @returns {string[]}
 */
export function addCategory(list, name) {
	return uniqueCategories([...(list || []), name]);
}

/**
 * Return a new list without the category (case-insensitive).
 * @param {string[]} list
 * @param {string} name
 * @returns {string[]}
 */
export function removeCategory(list, name) {
	const key = normalizeCategory(name).toLowerCase();
	return uniqueCategories((list || []).filter(c => normalizeCategory(c).toLowerCase() !== key));
}

/**
 * Colour for a category, stable for its (case-insensitive) name.
 * @param {string} name
 * @returns {string} hex colour from CATEGORY_COLORS
 */
export function categoryColor(name) {
	// FNV-1a hash of the lower-cased name
	let h = 0x811c9dc5;
	for (const ch of normalizeCategory(name).toLowerCase()) {
		h ^= ch.codePointAt(0);
		h = Math.imul(h, 0x01000193) >>> 0;
	}
	return CATEGORY_COLORS[h % CATEGORY_COLORS.length];
}

/**
 * All category names used by the given cards, sorted alphabetically.
 * @param {{ categories?: string[] }[]} entries
 * @returns {string[]}
 */
export function collectCategoryNames(entries) {
	const names = uniqueCategories((entries || []).flatMap(e => e.categories || []));
	return names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}

/**
 * Category suggestions for the "add category" box.
 * Existing categories that the card doesn't have yet and that contain the
 * query, plus a "create" entry when the query names a new category.
 * @param {string[]} allNames - every category in use
 * @param {string[]} current - the card's categories
 * @param {string} query - what the user typed
 * @returns {{ name: string, isNew: boolean }[]}
 */
export function suggestCategories(allNames, current, query) {
	const q = normalizeCategory(query);
	const qKey = q.toLowerCase();
	const out = [];
	for (const name of allNames || []) {
		if (hasCategory(current, name)) continue;
		if (qKey && !name.toLowerCase().includes(qKey)) continue;
		out.push({ name, isNew: false });
	}
	if (q && !hasCategory(allNames, q) && !hasCategory(current, q)) {
		out.push({ name: q, isNew: true });
	}
	return out;
}

/**
 * Filter cards by note/collection (record guids), category and due date.
 * @param {{ card: { due: Date }, recordGuid: string, categories?: string[] }[]} entries
 * @param {object} [opts]
 * @param {Set<string>|null} [opts.recordGuids] - keep only cards from these records
 * @param {string|null} [opts.category] - keep only cards with this category
 * @param {boolean} [opts.dueOnly] - keep only cards due at `now`
 * @param {Date} [opts.now]
 * @returns {Array} the matching entries, in their original order
 */
export function filterCards(entries, { recordGuids = null, category = null, dueOnly = false, now = new Date() } = {}) {
	return (entries || []).filter(e => {
		if (recordGuids && !recordGuids.has(e.recordGuid)) return false;
		if (category && !hasCategory(e.categories || [], category)) return false;
		if (dueOnly && !(e.card.due <= now)) return false;
		return true;
	});
}
