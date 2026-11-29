try {
	const root = document.documentElement;
	if (localStorage.getItem("nordyy.theme") === "light") root.dataset.theme = "light";
	if (localStorage.getItem("nordyy.motion") === "off") root.dataset.motion = "off";
} catch {
	// При закрытом хранилище первый кадр остаётся доступен в тёмной теме.
}

function preparePageTransition(event) {
	const transition = event.viewTransition;
	if (!transition) return;

	// Прерванный переход браузер заменяет обычной навигацией.
	transition.ready.catch(() => { });
	if (document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches) {
		transition.skipTransition();
	}
}

window.addEventListener("pageswap", preparePageTransition);
window.addEventListener("pagereveal", preparePageTransition);
