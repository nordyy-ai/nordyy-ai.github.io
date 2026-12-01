import { startPreloader } from "./preloader/preloader.js";

const root = document.documentElement;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const scene = document.querySelector("[data-scene]");
const canvas = document.querySelector("[data-particles]");
let motionAllowed = !reducedMotion.matches && root.dataset.motion !== "off";
let pageActive = true;
let started = false;
let field;
let motionObserver;

function syncMotion() {
	motionAllowed = !reducedMotion.matches && root.dataset.motion !== "off";
	if (!motionAllowed) {
		root.removeAttribute("data-intro");
		document.querySelectorAll("[data-revealed]").forEach((element) => element.removeAttribute("data-revealed"));
	}
	field?.update(motionAllowed && started);
}

function startExperience() {
	if (started) return;
	started = true;
	if (motionAllowed && !document.hidden && window.scrollY < 80 && !location.hash) root.dataset.intro = "";
	syncMotion();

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
}

new MutationObserver(syncMotion).observe(root, { attributes: true, attributeFilter: ["data-motion"] });
reducedMotion.addEventListener("change", syncMotion);

let fieldReady;
if (scene && canvas) {
	fieldReady = import("./particles.js").then(({ createField }) => {
		if (!pageActive) return;
		field = createField(scene, canvas);
		field?.update(motionAllowed && started);
	});
}
const universeReady = document.querySelector("[data-preload-universe]")
	? import("./projects/universe.js?v=4").then((scene) => scene.universeReady)
	: undefined;
const criticalReady = Promise.all([document.fonts?.ready, fieldReady, universeReady]);
criticalReady.catch(() => {
	// Статическое оформление остаётся доступным при сбое графики.
});

window.addEventListener("nordyy:preloader-reveal", startExperience, { once: true });
if (root.dataset.preloader === "boot") startPreloader({ ready: criticalReady });
else startExperience();

window.addEventListener("pagehide", (event) => {
	if (event.persisted) return;
	pageActive = false;
	field?.dispose();
	motionObserver?.disconnect();
});
window.addEventListener("pageshow", (event) => {
	if (event.persisted) startExperience();
});
