import { createLetterField, smooth } from "./particles.js";

const TYPE_INTERVAL = 65;
const TYPE_DURATION = TYPE_INTERVAL * 6;
const DOT_INTERVAL = 420;
const SWEEP_DURATION = 850;
const DISSOLVE_DURATION = 1530;

function waitForPage(signal) {
	if (document.readyState === "complete") return Promise.resolve();
	return new Promise((resolve) => window.addEventListener("load", resolve, { once: true, signal }));
}

export function startPreloader({ ready } = {}) {
	const root = document.documentElement;
	if (root.dataset.preloader !== "boot") return;
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	const events = new AbortController();
	const options = { signal: events.signal };
	const overlay = document.createElement("div");
	overlay.className = "nordyy-preloader";
	overlay.setAttribute("aria-hidden", "true");
	const backdrop = document.createElement("div");
	backdrop.className = "nordyy-preloader-backdrop";
	const canvas = document.createElement("canvas");
	canvas.className = "nordyy-preloader-canvas";
	const status = document.createElement("div");
	status.className = "nordyy-preloader-status";
	status.setAttribute("role", "status");
	status.textContent = root.lang === "ru" ? "Загрузка страницы. Escape пропускает заставку."
		: "Loading page. Press Escape to skip.";
	const inert = [];
	let frame = 0;
	let timer = 0;
	let testTimer = 0;
	let field;
	let phase = "typing";
	let count = 0;
	let dot = false;
	let loaded = false;
	let revealed = false;
	let elapsed = 0;
	let started = performance.now();

	function reveal() {
		if (revealed) return;
		revealed = true;
		window.dispatchEvent(new Event("nordyy:preloader-reveal"));
	}

	function finish(resume = true) {
		if (events.signal.aborted) return;
		events.abort();
		cancelAnimationFrame(frame);
		clearTimeout(timer);
		clearTimeout(testTimer);
		observer.disconnect();
		for (const element of inert) element.inert = false;
		overlay.remove();
		status.remove();
		delete root.dataset.preloader;
		delete root.dataset.preloaderTest;
		if (resume) reveal();
	}

	function guard(callback) {
		return (...args) => {
			if (events.signal.aborted) return;
			try {
				callback(...args);
			} catch (error) {
				console.warn("Заставка NORDYY отключена.", error);
				finish();
			}
		};
	}

	function render() {
		if (phase !== "dissolving") {
			field.type(count, dot);
			return;
		}
		field.dissolve(elapsed, SWEEP_DURATION);
		backdrop.style.opacity = String(1 - smooth(elapsed / 1350));
	}

	const tick = guard((now) => {
		frame = 0;
		elapsed = Math.max(0, now - started);
		if (phase === "typing") {
			count = Math.min(6, Math.floor(elapsed / TYPE_INTERVAL));
			render();
			if (count === 6) {
				if (loaded) beginDissolve();
				else beginWaiting();
				return;
			}
		} else if (elapsed >= DISSOLVE_DURATION) {
			finish();
			return;
		} else {
			render();
		}
		frame = requestAnimationFrame(tick);
	});

	function beginDissolve() {
		clearTimeout(timer);
		phase = "dissolving";
		dot = false;
		elapsed = 0;
		started = performance.now();
		root.dataset.preloader = "revealing";
		reveal();
		render();
		frame = requestAnimationFrame(tick);
	}

	const blink = guard(() => {
		if (phase !== "waiting" || loaded) return;
		dot = !dot;
		render();
		timer = window.setTimeout(blink, DOT_INTERVAL);
	});

	function beginWaiting() {
		phase = "waiting";
		dot = true;
		render();
		timer = window.setTimeout(blink, DOT_INTERVAL);
	}

	function onPreference() {
		if (root.dataset.motion === "off" || reduced.matches) finish();
	}

	const observer = new MutationObserver(onPreference);
	if (root.dataset.motion === "off" || reduced.matches) {
		finish();
		return;
	}
	overlay.append(backdrop, canvas);
	document.body.append(overlay, status);
	try {
		field = createLetterField(canvas);
	} catch (error) {
		console.warn("Холст заставки NORDYY недоступен.", error);
	}
	if (!field) {
		finish();
		return;
	}

	for (const element of document.body.children) {
		if (element === overlay || element === status || element.inert || element.matches("script, style, link")) continue;
		element.inert = true;
		inert.push(element);
	}
	root.dataset.preloader = "active";
	window.dispatchEvent(new Event("nordyy:preloader-start"));
	window.addEventListener("resize", guard(() => {
		field.resize();
		render();
	}), { ...options, passive: true });
	window.addEventListener("keydown", (event) => {
		if (event.key !== "Escape") return;
		event.stopImmediatePropagation();
		finish();
	}, { ...options, capture: true });
	window.addEventListener("pagehide", () => finish(false), options);
	reduced.addEventListener("change", onPreference, options);
	observer.observe(root, { attributes: true, attributeFilter: ["data-motion"] });
	frame = requestAnimationFrame(tick);

	// Режим наблюдения включается только явным параметром на локальной главной.
	const testWait = root.hasAttribute("data-preloader-test")
		? new Promise((resolve) => { testTimer = window.setTimeout(resolve, 3000); })
		: undefined;
	Promise.all([waitForPage(events.signal), ready, testWait]).then(guard(() => {
		loaded = true;
		if (phase === "waiting") beginDissolve();
	}), () => finish());
}
