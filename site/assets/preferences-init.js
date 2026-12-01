document.documentElement.dataset.theme = "dark";

try {
	const root = document.documentElement;
	if (localStorage.getItem("nordyy.motion") === "off") root.dataset.motion = "off";
	if (localStorage.getItem("nordyy.orbits") === "paused") root.dataset.orbits = "paused";
} catch {
	// При закрытом хранилище первый кадр остаётся доступен в тёмной теме.
}

// Передача первого кадра действует только для ожидаемого документа в этой вкладке.
try {
	const root = document.documentElement;
	const key = "nordyy.universe-arrival";
	const handoff = JSON.parse(sessionStorage.getItem(key) ?? "null");
	if (handoff?.path === location.pathname) {
		sessionStorage.removeItem(key);
		if (handoff.expires > Date.now() && root.dataset.motion !== "off"
			&& !matchMedia("(prefers-reduced-motion: reduce)").matches) {
			root.dataset.universeArrival = "";
			window.addEventListener("pageshow", () => {
				setTimeout(() => { delete root.dataset.universeArrival; }, 600);
			}, { once: true });
		}
	}
} catch {
	// Переход не зависит от доступности хранилища.
}

function preparePageTransition(event) {
	const transition = event.viewTransition;
	if (!transition) return;

	// Прерванный переход браузер заменяет обычной навигацией.
	transition.ready.catch(() => { });
	const { dataset } = document.documentElement;
	if (dataset.motion === "off" || "preloader" in dataset || "universeArrival" in dataset || "universeDeparture" in dataset
		|| matchMedia("(prefers-reduced-motion: reduce)").matches) {
		transition.skipTransition();
	}
}

window.addEventListener("pageswap", preparePageTransition);
window.addEventListener("pagereveal", preparePageTransition);

// Настройки доступны и в файловом просмотре, где браузер может блокировать ES-модули.
function initHeaderSettings() {
	const settings = document.querySelector("details.settings");
	if (!settings) return;
	const root = document.documentElement;
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	const toggle = settings.querySelector("summary");
	const theme = settings.querySelector("[data-theme-control]");
	const motion = settings.querySelector("[data-motion-control]");
	const orbit = settings.querySelector("[data-orbit-control]");

	function close(returnFocus = false) {
		if (!settings.open) return;
		settings.open = false;
		if (returnFocus) toggle.focus({ preventScroll: true });
	}

	function sync() {
		const motionEnabled = !reduced.matches && root.dataset.motion !== "off";
		if (motion) {
			motion.setAttribute("aria-pressed", String(motionEnabled));
			motion.disabled = reduced.matches;
			motion.title = motion.disabled ? motion.dataset.systemLabel : "";
		}
		if (orbit) {
			const running = root.dataset.orbits !== "paused";
			orbit.setAttribute("aria-pressed", String(running && motionEnabled));
			orbit.disabled = !motionEnabled;
			orbit.title = orbit.disabled ? orbit.dataset.systemLabel : "";
			orbit.querySelector("[data-orbit-label]").textContent =
				running ? orbit.dataset.pauseLabel : orbit.dataset.resumeLabel;
		}
	}

	function apply(key, value) {
		root.dataset[key] = value;
		try {
			localStorage.setItem(`nordyy.${key}`, value);
		} catch {
			// Для текущей страницы настройка хранится в DOM.
		}
		sync();
		close(true);
	}

	theme?.addEventListener("click", () => close(true));
	motion?.addEventListener("click", () => apply("motion", root.dataset.motion === "off" ? "on" : "off"));
	orbit?.addEventListener("click", () => apply("orbits", root.dataset.orbits === "paused" ? "running" : "paused"));

	function onOutside(event) {
		if (settings.open && !settings.contains(event.target)) close();
	}
	document.addEventListener("pointerdown", onOutside);
	document.addEventListener("focusin", onOutside);
	window.addEventListener("scroll", () => close(), { passive: true });
	window.addEventListener("pageshow", () => close());
	document.addEventListener("keydown", (event) => {
		if (!settings.open || event.key !== "Escape") return;
		event.preventDefault();
		event.stopPropagation();
		close(true);
	});
	reduced.addEventListener("change", sync);
	window.addEventListener("storage", (event) => {
		const fallbacks = { motion: "on", orbits: "running" };
		for (const [key, fallback] of Object.entries(fallbacks)) {
			if (event.key === null || event.key === `nordyy.${key}`) {
				root.dataset[key] = event.newValue ?? fallback;
			}
		}
		sync();
	});
	sync();
	for (const control of [theme, motion, orbit]) {
		if (control) control.hidden = false;
	}
}

document.addEventListener("DOMContentLoaded", initHeaderSettings, { once: true });
