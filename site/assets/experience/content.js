import { mix, segment, smooth } from "./math.js";
import { createReconstruction } from "./reconstruction.js";

export function createContent(root, header) {
	const focus = document.querySelector("#focus");
	const canvas = focus.querySelector(".focus-neurons");
	const skip = focus.querySelector(".focus-skip");
	const items = [...focus.querySelectorAll("h2, .focus-item")];
	const notes = [...document.querySelectorAll(".notes-grid .note")];
	const footer = document.querySelector(".site-footer");
	const reconstruction = createReconstruction(canvas, focus, items);
	const timeline = [0, 0.19, 0.45, 0.72, 1];
	let active = false;
	let remeasure = false;
	let icons;
	// Маска иконок использует те же контуры, что и обычная разметка.
	fetch(new URL("../icons.svg", import.meta.url))
		.then((response) => response.ok ? response.text() : "")
		.then((svg) => {
			if (!svg) return;
			icons = new DOMParser().parseFromString(svg, "image/svg+xml");
			remeasure = true;
		})
		.catch(() => {});

	function begin() {
		if (active) return;
		active = true;
		remeasure = true;
		canvas.hidden = false;
		skip.hidden = false;
	}

	function end() {
		if (!active) return;
		active = false;
		canvas.hidden = true;
		skip.hidden = true;
		for (const item of items) {
			item.style.removeProperty("opacity");
			item.style.removeProperty("pointer-events");
		}
	}

	function render(time) {
		if (remeasure) {
			reconstruction.rebuild(icons);
			remeasure = false;
		}

		reconstruction.clear();
		const bounds = focus.getBoundingClientRect();
		const start = bounds.top + scrollY - header.offsetHeight;
		const targetFor = (rect) => Math.max(start, rect.top + scrollY - header.offsetHeight - 36);
		let target = start;
		const stacked = items[1].offsetTop !== items[2].offsetTop;
		let origin = { x: bounds.width * 0.24, y: 0 };
		for (const [index, item] of items.entries()) {
			const current = segment(time, timeline[index], timeline[index + 1]);
			const rect = item.getBoundingClientRect();
			reconstruction.render(item, current, origin);
			origin = { x: rect.left - bounds.left + rect.width * 0.3, y: rect.top - bounds.top + rect.height * 0.6 };
			if (stacked && index > 1 && current > 0) {
				target = mix(target, targetFor(rect), smooth(current, 0, 0.52));
			}
		}
		window.scrollTo({ top: target, behavior: "instant" });
	}

	function revealNotesAndFooter() {
		const height = root.clientHeight;
		const remaining = Math.max(0, root.scrollHeight - height - scrollY);
		for (const note of notes) {
			const visible = height - note.getBoundingClientRect().top;
			// В конце страницы нижний блок должен полностью встать на место даже на узком экране.
			const end = Math.min(0.49, (visible + remaining - 1) / height);
			const start = Math.min(0.32, end - 0.12);
			note.style.setProperty("--arrival", active ? 0 : smooth(visible / height, start, end));
		}
		const rect = footer.getBoundingClientRect();
		const visible = segment(height - rect.top, 0, rect.height);
		footer.style.setProperty("--arrival", active ? 0 : smooth(visible, 0, 0.98));
		root.dataset.cinematicContent = "";
	}

	function reset() {
		end();
		delete root.dataset.cinematicContent;
		for (const element of [...notes, footer]) element.style.removeProperty("--arrival");
	}

	return { begin, end, render, revealNotesAndFooter, reset, resize: () => { remeasure = true; } };
}
