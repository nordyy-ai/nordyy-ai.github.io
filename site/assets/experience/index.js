import { clamp, segment, smooth } from "./math.js";
import { APPROACH_START, createSpace } from "./space.js";
import { createTerminal } from "./terminal.js?v=3";
import { createReconstruction } from "./reconstruction.js?v=3";
import { createContent } from "./focus-sequence.js";

const GATE = 0.84;
const FIRST_TEXT = 0.76;
const FIRST_DURATION = 5.4;
const SECOND_DURATION = 4.2;
const SCRUB_RATE = 0.24;
const APPROACH_DURATION_FACTOR = 1.1;

function scrubPosition(value) {
	return value + Math.max(0, value - APPROACH_START) * (APPROACH_DURATION_FACTOR - 1);
}

function scrubProgress(current, target, elapsed) {
	const position = scrubPosition(current);
	const step = elapsed * SCRUB_RATE;
	const next = position + clamp(scrubPosition(target) - position, -step, step);
	if (next <= APPROACH_START) return next;
	return APPROACH_START + (next - APPROACH_START) / APPROACH_DURATION_FACTOR;
}

function start() {
	const root = document.documentElement;
	const journey = document.querySelector("#cinematic");
	const stage = journey?.querySelector(".cinematic-stage");
	const header = document.querySelector(".site-header");
	const canvas = stage?.querySelector("[data-space]");
	const textCanvas = stage?.querySelector("[data-reconstruction]");
	const projectStage = stage?.querySelector("[data-project-stage]");
	const project = document.querySelector("#project");
	const controls = stage?.querySelector(".cinematic-controls");
	const forward = controls?.querySelector("[data-continue]");
	const reverse = controls?.querySelector("[data-reverse]");
	const trigger = document.querySelector(".hero .button-primary");
	const terminalRoot = stage?.querySelector(".cinematic-terminal");
	if (!header || !canvas || !textCanvas || !projectStage || !project || !forward || !reverse || !terminalRoot) return;
	const projectSlot = document.createComment("Исходное место раздела о проекте");
	project.before(projectSlot);
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	const terminal = createTerminal(terminalRoot);
	if (!terminal) return;
	let space;
	let reconstruction;
	let content;
	let controller;
	let frame = 0;
	let lastTick = 0;
	let progress = 0;
	let time = 0;
	let playing = 0;
	let destination = 0;
	let touchY = null;
	let done = ["#project", "#focus"].includes(location.hash);
	let failed = false;
	let formingFocus = false;
	let measure = true;
	let renderedProgress = -1;
	let renderedTime = -1;
	let headerHeight = 0;

	function schedule() {
		if (!frame && space && !document.hidden) frame = requestAnimationFrame(render);
	}

	function range() {
		return Math.max(1, journey.offsetHeight - stage.offsetHeight);
	}

	function jump(value) {
		const top = journey.getBoundingClientRect().top + scrollY - header.offsetHeight + range() * value;
		window.scrollTo({ top, behavior: "instant" });
	}

	function scrollProgress() {
		return (header.offsetHeight - journey.getBoundingClientRect().top) / range();
	}

	function boundScroll() {
		const raw = scrollProgress();
		if (raw <= GATE || done || formingFocus) return raw;
		// Прокрутка может пересечь всю сцену раньше, чем отрисуется следующий кадр.
		jump(GATE);
		return GATE;
	}

	function unlock() {
		root.removeAttribute("data-cinematic-lock");
		controls.hidden = true;
		stage.removeAttribute("data-cinematic-playing");
	}

	function placeProject(inStage) {
		if (inStage === (project.parentElement === projectStage)) return;
		if (inStage) {
			projectStage.append(project);
			reconstruction.rebuild();
		} else {
			projectSlot.after(project);
		}
		renderedTime = -1;
	}

	function enter(next) {
		if (!space || !content || journey.hidden) return;
		playing = Math.sign(next - time);
		destination = next;
		root.dataset.cinematicLock = "";
		stage.dataset.cinematicPlaying = "true";
		controls.hidden = true;
		if (next === 1) {
			placeProject(false);
			formingFocus = true;
			content.begin();
		} else {
			jump(GATE);
		}
		schedule();
	}

	function steer(direction) {
		if (!direction) return;
		if (!root.hasAttribute("data-cinematic-lock")) {
			if (done) return;
			const raw = scrollProgress();
			const target = clamp(raw / GATE);
			if (raw > 0 && raw <= GATE + 0.002 && (target - progress) * direction < -0.025) {
				jump(progress * GATE);
			}
			return;
		}
		if (direction === playing) return;
		if (!controls.hidden) {
			enter(direction < 0 ? 0 : 1);
			return;
		}
		destination = direction < 0 ? 0 : formingFocus ? 1 : FIRST_TEXT;
		playing = direction;
		stage.dataset.cinematicPlaying = "true";
		controls.hidden = true;
		schedule();
	}

	function skip() {
		playing = 0;
		time = 1;
		progress = 1;
		done = true;
		formingFocus = false;
		unlock();
		content.end();
		placeProject(false);
		project.tabIndex = -1;
		project.focus({ preventScroll: true });
		project.scrollIntoView({ behavior: "instant" });
		schedule();
	}

	function capturePosition() {
		const top = header.offsetHeight;
		const scene = journey.getBoundingClientRect();
		if (!formingFocus && scene.top <= top && scene.bottom > top) return { scene: true };
		const scroller = document.scrollingElement ?? root;
		if (scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop <= 2) return { bottom: true };
		const elements = document.querySelectorAll(".hero, .content #project, #focus, .notes-grid, .site-footer");
		for (const element of elements) {
			const rect = element.getBoundingClientRect();
			if (rect.bottom > top && rect.top < innerHeight) return { element, top: rect.top };
		}
		return null;
	}

	function restorePosition(position) {
		const scroller = document.scrollingElement ?? root;
		if (position.scene) {
			project.scrollIntoView({ behavior: "instant" });
		} else if (position.bottom) {
			window.scrollTo({ top: scroller.scrollHeight, behavior: "instant" });
		} else {
			const distance = position.element.getBoundingClientRect().top - position.top;
			if (Math.abs(distance) > 0.5) window.scrollBy({ top: distance, behavior: "instant" });
		}
	}

	function shutdown(keepPosition = false) {
		const position = keepPosition && !journey.hidden ? capturePosition() : null;
		unlock();
		placeProject(false);
		content?.dispose();
		content = undefined;
		if (frame) cancelAnimationFrame(frame);
		frame = 0;
		lastTick = 0;
		playing = 0;
		time = 0;
		progress = 0;
		done = false;
		formingFocus = false;
		space?.dispose();
		space = null;
		controller?.abort();
		controller = undefined;
		journey.hidden = true;
		delete root.dataset.cinematicReady;
		if (position) restorePosition(position);
	}

	function fail(error) {
		failed = true;
		shutdown(true);
		console.warn("Кинематографическая сцена недоступна.", error);
	}

	function renderSequence() {
		const form = segment(time, 0.49, FIRST_TEXT);
		placeProject(form > 0 && time <= FIRST_TEXT && !done);
		if (renderedTime === time) return;
		renderedTime = time;
		terminal.seek(segment(time, 0, 0.57));
		const origin = terminal.origin(stage);
		terminal.render(1 - smooth(form, 0.16, 0.75));
		reconstruction.clear();
		reconstruction.sparks(origin, segment(time, 0.50, 0.68));
		reconstruction.render(projectStage, form, origin);
	}

	function advance(elapsed) {
		const duration = formingFocus ? SECOND_DURATION / (1 - FIRST_TEXT) : FIRST_DURATION / FIRST_TEXT;
		const boundary = formingFocus && playing < 0 ? FIRST_TEXT : destination;
		const next = time + playing * elapsed / duration;
		if ((playing > 0 && next < boundary) || (playing < 0 && next > boundary)) {
			time = next;
			return;
		}
		time = boundary;
		if (formingFocus) {
			content.render(segment(time, FIRST_TEXT, 1));
			content.end();
			formingFocus = false;
			if (time === FIRST_TEXT) {
				jump(GATE);
				return;
			}
		}
		playing = 0;
		stage.removeAttribute("data-cinematic-playing");
		if (time === FIRST_TEXT) {
			controls.hidden = false;
			return;
		}
		done = time === 1;
		unlock();
		if (!done) jump(GATE - 0.025);
	}

	function render(now) {
		frame = 0;
		if (document.hidden || journey.hidden || !space || !content) return;
		try {
			renderFrame(now);
		} catch (error) {
			fail(error);
		}
	}

	function renderFrame(now) {
		const elapsed = lastTick ? Math.min(Math.max(0, (now - lastTick) / 1000), 0.04) : 0;
		lastTick = now;
		const height = header.offsetHeight;
		if (headerHeight !== height) {
			headerHeight = height;
			root.style.setProperty("--cinematic-header", `${height}px`);
		}
		if (formingFocus) {
			advance(elapsed);
			if (formingFocus) content.render(segment(time, FIRST_TEXT, 1));
			if (!playing) lastTick = 0;
			schedule();
			return;
		}
		content.revealNotesAndFooter();
		let raw = boundScroll();
		if (raw < GATE - 0.015 && done && progress > 0) {
			done = false;
			time = FIRST_TEXT;
			progress = 1;
			enter(0);
			raw = GATE;
		}
		const rect = journey.getBoundingClientRect();
		if (rect.bottom <= header.offsetHeight || rect.top > innerHeight) {
			lastTick = 0;
			return;
		}

		if (measure) {
			reconstruction.rebuild();
			renderedTime = -1;
			renderedProgress = -1;
			measure = false;
		}
		const target = clamp(raw / GATE);
		progress = scrubProgress(progress, target, elapsed);
		if (renderedProgress !== progress) {
			stage.style.setProperty("--scene-feather", 1 - smooth(progress, 0.0, 0.10));
			space.render(progress, root.dataset.theme === "light");
			renderedProgress = progress;
		}
		if (target > 0.999 && progress >= 0.999 && !done && time === 0 && !playing) {
			enter(FIRST_TEXT);
		}
		if (playing) advance(elapsed);
		renderSequence();
		if (playing || Math.abs(target - progress) > 0.0001) schedule();
		else lastTick = 0;
	}

	function configure() {
		if (failed || reduced.matches || root.dataset.motion === "off") {
			shutdown(true);
			return;
		}
		if (space) return;
		try {
			space = createSpace(canvas);
			reconstruction = createReconstruction(textCanvas, stage, [projectStage]);
			content = createContent(root, header, fail);
		} catch (error) {
			fail(error);
			return;
		}

		controller = new AbortController();
		const options = { signal: controller.signal };
		window.addEventListener("scroll", schedule, { ...options, passive: true });
		window.addEventListener("wheel", (event) => {
			if (!event.ctrlKey && Math.abs(event.deltaY) > Math.abs(event.deltaX)) steer(Math.sign(event.deltaY));
		}, { ...options, passive: true });
		window.addEventListener("touchstart", (event) => {
			touchY = event.touches.length === 1 ? event.touches[0].clientY : null;
		}, { ...options, passive: true });
		window.addEventListener("touchmove", (event) => {
			if (touchY === null || event.touches.length !== 1) return;
			const next = event.touches[0].clientY;
			if (Math.abs(touchY - next) < 8) return;
			steer(Math.sign(touchY - next));
			touchY = next;
		}, { ...options, passive: true });
		window.addEventListener("resize", () => { measure = true; content.resize(); schedule(); }, options);
		window.visualViewport?.addEventListener("resize", schedule, options);
		window.visualViewport?.addEventListener("scroll", schedule, { ...options, passive: true });
		document.addEventListener("visibilitychange", () => { lastTick = 0; schedule(); }, options);
		canvas.addEventListener("webglcontextlost", (event) => {
			event.preventDefault();
			failed = true;
			shutdown(true);
		}, options);
		journey.hidden = false;
		root.dataset.cinematicReady = "";
		if (done) progress = 1;
		measure = true;
		schedule();
	}

	forward.addEventListener("click", () => enter(1));
	reverse.addEventListener("click", () => enter(0));
	trigger?.addEventListener("click", (event) => {
		if (journey.hidden) return;
		event.preventDefault();
		journey.scrollIntoView({ behavior: "smooth" });
	});
	window.addEventListener("keydown", (event) => {
		if (event.key === "Escape" && root.hasAttribute("data-cinematic-lock")) skip();
		if (!space || event.altKey || event.ctrlKey || event.metaKey) return;
		if (["ArrowUp", "PageUp", "Home"].includes(event.key)) steer(-1);
		if (["ArrowDown", "PageDown", "End"].includes(event.key)) steer(1);
	});
	const settings = new MutationObserver((changes) => {
		if (changes.some(({ attributeName }) => attributeName === "data-motion")) configure();
		renderedProgress = -1;
		renderedTime = -1;
		schedule();
	});
	settings.observe(root, { attributes: true, attributeFilter: ["data-motion", "data-theme"] });
	reduced.addEventListener("change", configure);
	window.addEventListener("pagehide", () => shutdown());
	window.addEventListener("pageshow", configure);
	document.fonts.ready.then(() => { measure = true; content?.resize(); schedule(); });
	configure();
}

start();
