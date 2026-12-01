import { CORE_RADIUS, INITIAL_CAMERA, createOrbits, pointOnOrbit, screenProjection } from "./geometry.js";
import { createRenderer } from "./renderer.js";

const TRAVEL_MS = 970;
const ORBIT_RAMP_SECONDS = 0.38;
const HISTORY_KEY = "nordyy.project-universe.projects";
const MINIMUM_TARGET = 44;
const HANDOFF_KEY = "nordyy.universe-arrival";

function chooseDossier(dossiers) {
	let stored;
	let history = [];
	try {
		stored = window.sessionStorage;
		const value = JSON.parse(stored.getItem(HISTORY_KEY) ?? "[]");
		if (Array.isArray(value)) history = value.filter(id => dossiers.some(link => link.dataset.dossier === id));
	} catch {
		// Закрытое хранилище не мешает случайному выбору.
	}
	const unseen = dossiers.filter(link => !history.includes(link.dataset.dossier));
	const choices = unseen.length ? unseen : dossiers;
	const chosen = choices[Math.floor(Math.random() * choices.length)];
	if (!chosen) return null;
	try {
		stored?.setItem(HISTORY_KEY, JSON.stringify([...(unseen.length ? history : []), chosen.dataset.dossier]));
	} catch {
		// В приватном режиме сохраняется обычная навигация.
	}
	return chosen;
}

function positionControl(control, projection, width) {
	const size = Math.max(MINIMUM_TARGET, projection.radius * 2);
	const style = control.style;
	style.setProperty("--object-x", `${projection.x}px`);
	style.setProperty("--object-y", `${projection.y}px`);
	style.setProperty("--object-size", `${size}px`);
	const labelX = Math.max(84, Math.min(width - 84, projection.x));
	style.setProperty("--label-shift", `${labelX - projection.x}px`);
	style.zIndex = String(Math.max(1, Math.round(1000 - projection.depth * 60)));
}

function start(markReady, failReady) {
	const section = document.querySelector("[data-universe]");
	const stage = section.querySelector("[data-stage]");
	const core = stage.querySelector("[data-core]");
	const canvas = stage.querySelector("canvas");
	const veil = document.querySelector("[data-travel-veil]");
	const dossiers = [...document.querySelectorAll("[data-dossier]")];
	const orbits = createOrbits(dossiers.length);
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	const root = document.documentElement;
	const events = new AbortController();
	const options = { signal: events.signal };
	let renderer;
	let lost = false;
	let failed = false;
	let visible = false;
	let visibilityKnown = false;
	let active = true;
	let frame = 0;
	let previous = 0;
	let time = 0;
	let travel;
	let timer = 0;
	let leaving = false;
	let width = 1;
	let height = 1;
	let focal = 1;
	let orbitRate = root.dataset.orbits === "paused" ? 0 : 1;

	const satellites = orbits.map((orbit, index) => {
		const button = document.createElement("button");
		button.type = "button";
		button.className = "universe-satellite";
		button.hidden = true;
		button.setAttribute("aria-label", `${section.dataset.unknown} ${index + 1}`);
		const label = document.createElement("span");
		label.className = "satellite-label";
		label.setAttribute("aria-hidden", "true");
		label.textContent = section.dataset.unknown;
		button.append(label);
		stage.append(button);
		const satellite = { button, orbit, radius: 0.335 + index * 0.018, scale: 1, hovered: false };
		button.addEventListener("pointerenter", (event) => {
			satellite.hovered = event.pointerType !== "touch";
			schedule();
		}, options);
		button.addEventListener("pointerleave", () => {
			satellite.hovered = false;
			schedule();
		}, options);
		button.addEventListener("focus", schedule, options);
		button.addEventListener("blur", schedule, options);
		button.addEventListener("click", () => openRandom(index), options);
		return satellite;
	});

	function motionEnabled() {
		return active && !reduced.matches && root.dataset.motion !== "off";
	}

	function ready(enabled) {
		stage.toggleAttribute("data-live", enabled);
		canvas.hidden = !enabled;
		for (const { button } of satellites) button.hidden = !enabled;
		if (!enabled) core.removeAttribute("style");
	}

	function measure() {
		width = Math.max(1, stage.clientWidth);
		height = Math.max(1, stage.clientHeight);
		focal = Math.min(2.05, width / height * 1.22);
	}

	function render(now) {
		frame = 0;
		const elapsed = previous ? Math.min((now - previous) / 1000, 0.045) : 0;
		previous = now;
		const targetRate = root.dataset.orbits === "paused" ? 0 : 1;
		const change = targetRate - orbitRate;
		const ramp = Math.min(elapsed, Math.abs(change) * ORBIT_RAMP_SECONDS);
		const nextRate = orbitRate + Math.sign(change) * ramp / ORBIT_RAMP_SECONDS;
		// Время сцены непрерывно при остановке и возобновлении орбит.
		time += ramp * (orbitRate + nextRate) / 2 + (elapsed - ramp) * targetRate;
		orbitRate = ramp === Math.abs(change) * ORBIT_RAMP_SECONDS ? targetRate : nextRate;
		const progress = travel ? Math.min(1, (now - travel.start) / TRAVEL_MS) : 0;
		const ease = progress * progress * (3 - 2 * progress);
		veil.style.opacity = String(Math.max(0, (progress - 0.62) / 0.38) ** 1.15);
		let camera = INITIAL_CAMERA;
		if (travel) {
			const [x, y, z] = travel.point;
			const destination = z + Math.max(0.94, travel.radius * 1.45);
			camera = {
				x: x * ease,
				y: y * ease,
				z: INITIAL_CAMERA.z + (destination - INITIAL_CAMERA.z) * ease,
			};
		}

		const coreProjection = screenProjection([0, 0, 0], CORE_RADIUS, camera, width, height, focal);
		const objects = [{
			core: true, point: [0, 0, 0], radius: CORE_RADIUS, seed: 0.4,
			accent: core.matches(":hover, :focus-visible") ? 0.55 : 0,
			opacity: travel && travel.index !== -1 ? 1 - ease : 1,
		}];
		if (!travel) positionControl(core, coreProjection, width);
		let scaling = false;
		for (const [index, satellite] of satellites.entries()) {
			const { orbit, button, radius, hovered } = satellite;
			const point = travel?.index === index
				? travel.point
				: pointOnOrbit(orbit, orbit.phase + time * orbit.speed);
			satellite.point = point;
			const engaged = hovered || button.matches(":focus-visible");
			const desired = engaged ? 1.65 : 1;
			satellite.scale += (desired - satellite.scale) * (1 - Math.exp(-elapsed * 10));
			if (Math.abs(desired - satellite.scale) < 0.002) satellite.scale = desired;
			else scaling = true;
			const visibleRadius = radius * satellite.scale;
			if (!travel) {
				const projection = screenProjection(point, visibleRadius, camera, width, height, focal);
				positionControl(button, projection, width);
			}
			objects.push({
				core: false, point, radius: visibleRadius, seed: index * 1.53 + 0.73,
				accent: (satellite.scale - 1) / 0.65,
				opacity: travel && travel.index !== index ? 1 - ease : 1,
			});
		}
		try {
			renderer.draw({ width, height, focal, camera, objects, time, travel: ease, light: root.dataset.theme === "light" });
			markReady();
		} catch (error) {
			failed = true;
			renderer.dispose();
			renderer = undefined;
			ready(false);
			failReady(error);
			if (travel) finish();
			return;
		}
		if (travel && progress >= 1) {
			requestAnimationFrame(finish);
			return;
		}
		const covering = root.dataset.preloader === "boot" || root.dataset.preloader === "active";
		if (!covering && (travel || scaling || orbitRate > 0 || targetRate > 0)) schedule();
		else previous = 0;
	}

	function schedule() {
		if (!frame && renderer && visible && motionEnabled() && !document.hidden) {
			frame = requestAnimationFrame(render);
		}
	}

	function finish() {
		if (!travel || leaving) return;
		leaving = true;
		clearTimeout(timer);
		veil.style.opacity = "1";
		try {
			sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({
				path: new URL(travel.url).pathname,
				expires: Date.now() + 15000,
			}));
		} catch {
			// Обычный переход остаётся доступен.
		}
		location.assign(travel.url);
	}

	function stopFrame() {
		if (frame) cancelAnimationFrame(frame);
		frame = 0;
		previous = 0;
	}

	function sync() {
		if (!active) return;
		if (!motionEnabled() || document.hidden || !visible) {
			stopFrame();
			if (travel) finish();
		}
		if (!motionEnabled() && renderer) {
			renderer.dispose();
			renderer = undefined;
		}
		const enabled = motionEnabled() && !lost && !failed;
		if (enabled && visible && !document.hidden && !renderer) {
			try {
				renderer = createRenderer(canvas, orbits);
				failed = !renderer;
			} catch (error) {
				failed = true;
				console.warn("Рендерер Project Universe недоступен.", error);
			}
		}
		ready(Boolean(enabled && renderer));
		if (failed || lost) failReady(new Error("Графика Projects недоступна."));
		else if (!enabled || document.hidden || (visibilityKnown && !visible)) markReady();
		schedule();
	}

	function navigate(url, index) {
		if (travel) return;
		if (!renderer || !motionEnabled() || lost || !visible) {
			location.assign(url);
			return;
		}
		const target = satellites[index];
		travel = {
			url, index, point: target?.point ?? [0, 0, 0],
			radius: target ? target.radius * target.scale : CORE_RADIUS, start: performance.now(),
		};
		section.dataset.travel = "";
		root.dataset.universeDeparture = "";
		timer = window.setTimeout(finish, TRAVEL_MS + 250);
		schedule();
	}

	function openRandom(index) {
		if (travel) return;
		const target = chooseDossier(dossiers);
		if (target) navigate(target.href, index);
	}

	core.addEventListener("click", event => {
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !renderer || !motionEnabled()) return;
		event.preventDefault();
		navigate(core.href, -1);
	}, options);
	canvas.addEventListener("webglcontextlost", event => {
		event.preventDefault();
		lost = true;
		stopFrame();
		renderer?.dispose();
		renderer = undefined;
		sync();
		if (travel) finish();
	}, options);
	canvas.addEventListener("webglcontextrestored", () => {
		lost = false;
		sync();
	}, options);

	const intersection = new IntersectionObserver(([entry]) => {
		visibilityKnown = true;
		visible = entry.isIntersecting;
		sync();
	});
	intersection.observe(stage);
	core.addEventListener("pointerenter", schedule, options);
	core.addEventListener("pointerleave", schedule, options);
	core.addEventListener("focus", schedule, options);
	core.addEventListener("blur", schedule, options);

	const size = new ResizeObserver(() => {
		measure();
		schedule();
	});
	size.observe(stage);
	measure();

	const settings = new MutationObserver(sync);
	settings.observe(root, { attributes: true, attributeFilter: ["data-motion", "data-theme", "data-orbits"] });
	reduced.addEventListener("change", sync, options);
	document.addEventListener("visibilitychange", sync, options);
	window.addEventListener("nordyy:preloader-reveal", schedule, options);
	window.addEventListener("pageshow", () => {
		active = true;
		travel = undefined;
		leaving = false;
		veil.style.opacity = "0";
		delete section.dataset.travel;
		delete root.dataset.universeDeparture;
		sync();
	}, options);
	window.addEventListener("pagehide", event => {
		active = false;
		clearTimeout(timer);
		stopFrame();
		if (event.persisted) return;
		settings.disconnect();
		intersection.disconnect();
		size.disconnect();
		renderer?.dispose();
		events.abort();
	}, options);
}

export const universeReady = new Promise((resolve, reject) => start(resolve, reject));
