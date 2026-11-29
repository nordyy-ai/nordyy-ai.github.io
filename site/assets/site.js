const root = document.documentElement;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const themeButton = document.querySelector("[data-theme-control]");
const motionButton = document.querySelector("[data-motion-control]");
const scene = document.querySelector("[data-scene]");
const canvas = document.querySelector("[data-particles]");
let motionAllowed = !reducedMotion.matches && root.dataset.motion !== "off";
let field;
let motionObserver;

function writePreference(key, value) {
	root.dataset[key] = value;
	try {
		localStorage.setItem(`nordyy.${key}`, value);
	} catch {
		// Для текущей страницы настройка хранится на корневом элементе.
	}
}

function sync() {
	motionAllowed = !reducedMotion.matches && root.dataset.motion !== "off";
	themeButton?.setAttribute("aria-pressed", String(root.dataset.theme === "light"));
	if (motionButton) {
		motionButton.setAttribute("aria-pressed", String(motionAllowed));
		motionButton.disabled = reducedMotion.matches;
		motionButton.title = reducedMotion.matches ? motionButton.dataset.systemLabel : motionButton.getAttribute("aria-label");
	}
	if (!motionAllowed) {
		root.removeAttribute("data-intro");
		document.querySelectorAll("[data-revealed]").forEach((element) => element.removeAttribute("data-revealed"));
	}
	field?.update(motionAllowed);
}

themeButton?.addEventListener("click", () => {
	writePreference("theme", root.dataset.theme === "light" ? "dark" : "light");
	sync();
});
motionButton?.addEventListener("click", () => {
	writePreference("motion", motionAllowed ? "off" : "on");
	sync();
});
reducedMotion.addEventListener("change", sync);
window.addEventListener("storage", (event) => {
	if (event.key === "nordyy.theme" || event.key === null) {
		root.dataset.theme = event.newValue === "light" ? "light" : "dark";
	}
	if (event.key === "nordyy.motion" || event.key === null) {
		root.dataset.motion = event.newValue === "off" ? "off" : "on";
	}
	if (event.key === null || event.key === "nordyy.theme" || event.key === "nordyy.motion") sync();
});
sync();
if (themeButton) themeButton.hidden = false;
if (motionButton) motionButton.hidden = false;

if (motionAllowed && !document.hidden && window.scrollY < 80 && !location.hash) root.dataset.intro = "";

if ("IntersectionObserver" in window) {
	motionObserver = new IntersectionObserver((entries, observer) => {
		for (const entry of entries) {
			if (!entry.isIntersecting) continue;
			if (motionAllowed) entry.target.dataset.revealed = "";
			observer.unobserve(entry.target);
		}
	}, { threshold: 0.08 });
	document.querySelectorAll("[data-reveal]").forEach((element) => motionObserver.observe(element));
}

let pageActive = true;
if (scene && canvas) {
	import("./particles.js").then(({ createField }) => {
		if (!pageActive) return;
		field = createField(scene, canvas);
		field?.update(motionAllowed);
	}).catch(() => {
		// Статическое свечение остаётся видимым, если модуль недоступен.
	});
}

window.addEventListener("pagehide", (event) => {
	if (event.persisted) return;
	pageActive = false;
	field?.dispose();
	motionObserver?.disconnect();
});
