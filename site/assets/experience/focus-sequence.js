import { mix, segment, smooth } from "./math.js";
import { createReconstruction } from "./reconstruction.js?v=3";

const TIMELINE = [0, 0.19, 0.45, 0.72, 1];

export function createContent(root, header, onError) {
	const focus = document.querySelector("#focus");
	const canvas = focus?.querySelector(".focus-neurons");
	const items = [...(focus?.querySelectorAll("h2, .focus-item") ?? [])];
	const notes = [...document.querySelectorAll(".notes-grid .note")];
	const footer = document.querySelector(".site-footer");
	if (!canvas || items.length !== TIMELINE.length - 1 || !footer) {
		throw new Error("Не найдены элементы сцены направлений.");
	}
	const reconstruction = createReconstruction(canvas, focus, items);
	const resources = new AbortController();
	const arrivals = new Map();
	const requestPrepare = window.requestIdleCallback
		? (callback) => window.requestIdleCallback(callback, { timeout: 500 })
		: (callback) => window.setTimeout(callback, 80);
	const cancelPrepare = window.cancelIdleCallback
		? (id) => window.cancelIdleCallback(id)
		: (id) => window.clearTimeout(id);
	let active = false;
	let pending = null;
	let measure = true;
	let positions;
	let stacked;
	let startWidth;
	let icons;
	let scrollPlan;

	function prepare() {
		if (!measure || resources.signal.aborted) return;
		const bounds = focus.getBoundingClientRect();
		if (!bounds.width || !bounds.height) return;
		reconstruction.rebuild(icons);
		positions = items.map((item) => {
			const rect = item.getBoundingClientRect();
			return {
				x: rect.left - bounds.left + rect.width * 0.3,
				y: rect.top - bounds.top + rect.height * 0.6,
				top: rect.top - bounds.top,
			};
		});
		startWidth = bounds.width;
		stacked = items[1].offsetTop !== items[2].offsetTop;
		measure = false;
	}

	function resize() {
		measure = true;
		scrollPlan = undefined;
		if (pending !== null || resources.signal.aborted) return;
		pending = requestPrepare(() => {
			pending = null;
			try {
				prepare();
			} catch (error) {
				onError(error);
			}
		});
	}

	// Маска иконок использует те же контуры, что и обычная разметка.
	fetch(new URL("../icons.svg", import.meta.url), { signal: resources.signal })
		.then((response) => response.ok ? response.text() : "")
		.then((svg) => {
			if (!svg || resources.signal.aborted) return;
			icons = new DOMParser().parseFromString(svg, "image/svg+xml");
			resize();
		})
		.catch(() => {});

	function begin() {
		active = true;
		scrollPlan = undefined;
		root.dataset.cinematicForming = "";
		root.dataset.cinematicContent = "";
		canvas.hidden = false;
	}

	function end() {
		if (!active) return;
		active = false;
		delete root.dataset.cinematicForming;
		canvas.hidden = true;
		for (const item of items) {
			item.style.removeProperty("opacity");
			item.style.removeProperty("pointer-events");
		}
	}

	function render(time) {
		prepare();
		// Временная нулевая высота при смене ориентации не скрывает обычный текст.
		if (!positions) return;
		const scroll = window.scrollY;
		if (!scrollPlan) {
			const scroller = document.scrollingElement ?? root;
			scrollPlan = {
				start: focus.getBoundingClientRect().top + scroll - header.offsetHeight,
				maximum: scroller.scrollHeight - scroller.clientHeight,
			};
		}
		const { start, maximum } = scrollPlan;
		let target = start;
		let origin = { x: startWidth * 0.24, y: 0 };
		reconstruction.clear();
		for (const [index, item] of items.entries()) {
			const current = segment(time, TIMELINE[index], TIMELINE[index + 1]);
			reconstruction.render(item, current, origin);
			origin = positions[index];
			if (stacked && index > 1 && current > 0) {
				target = mix(target, start + Math.max(0, origin.top - 36), smooth(current, 0, 0.52));
			}
		}
		const limited = Math.max(0, Math.min(target, maximum));
		if (Math.abs(limited - scroll) > 0.5) window.scrollTo({ top: limited, behavior: "instant" });
	}

	function setArrival(element, value) {
		const progress = Math.round(value * 1000) / 1000;
		if (arrivals.get(element) === progress) return;
		arrivals.set(element, progress);
		element.style.setProperty("--arrival", String(progress));
	}

	function revealNotesAndFooter() {
		const viewport = window.visualViewport;
		const height = Math.max(1, viewport?.height ?? root.clientHeight);
		const bottom = (viewport?.offsetTop ?? 0) + height;
		const scroller = document.scrollingElement ?? root;
		const first = notes[0]?.parentElement ?? footer;
		if (first.getBoundingClientRect().top > bottom) {
			root.removeAttribute("data-cinematic-end");
			return;
		}
		const remaining = Math.max(0, scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop);
		const atEnd = remaining <= 2;
		for (const note of notes) {
			const visible = bottom - note.getBoundingClientRect().top;
			// Нижний блок полностью встаёт на место даже на узком экране.
			const end = Math.min(0.49, (visible + remaining - 1) / height);
			const start = Math.min(0.32, end - 0.12);
			setArrival(note, smooth(visible / height, start, end));
		}
		const rect = footer.getBoundingClientRect();
		const visible = segment(bottom - rect.top, 0, rect.height);
		const arrival = atEnd ? 1 : smooth(visible, 0, 0.98);
		setArrival(footer, arrival);
		if (!root.hasAttribute("data-cinematic-content")) root.dataset.cinematicContent = "";
		root.toggleAttribute("data-cinematic-end", atEnd);
	}

	function dispose() {
		end();
		if (pending !== null) cancelPrepare(pending);
		resources.abort();
		delete root.dataset.cinematicContent;
		delete root.dataset.cinematicEnd;
		for (const element of [...notes, footer]) element.style.removeProperty("--arrival");
	}

	resize();
	return { begin, end, render, revealNotesAndFooter, dispose, resize };
}
