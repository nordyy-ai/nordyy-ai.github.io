(() => {
	const root = document.documentElement;
	const navigation = performance.getEntriesByType("navigation")[0];
	const referrer = document.referrer ? new URL(document.referrer) : null;
	const internal = referrer?.origin === location.origin;
	const test = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname)
		&& /^(?:\/site)?\/(?:ru\/)?(?:index\.html)?$/.test(location.pathname)
		&& new URLSearchParams(location.search).get("preloader-test") === "1";
	const rootRedirect = /^\/(?:index\.html)?$/.test(referrer?.pathname ?? "")
		&& /^\/site\/(?:index\.html)?$/.test(location.pathname);
	if (location.protocol === "file:" || root.dataset.motion === "off" || "universeArrival" in root.dataset
		|| matchMedia("(prefers-reduced-motion: reduce)").matches || navigation?.type === "back_forward"
		|| (internal && !rootRedirect && !test && navigation?.type !== "reload")) return;

	root.dataset.preloader = "boot";
	if (test) root.dataset.preloaderTest = "";

	const events = new AbortController();
	const options = { signal: events.signal };
	function cancelBoot() {
		events.abort();
		clearTimeout(watchdog);
		if (root.dataset.preloader !== "boot") return;
		delete root.dataset.preloader;
		delete root.dataset.preloaderTest;
		window.dispatchEvent(new Event("nordyy:preloader-reveal"));
	}
	// Этот таймер страхует только запуск модуля, а не определяет готовность страницы.
	const watchdog = window.setTimeout(cancelBoot, 3000);
	window.addEventListener("nordyy:preloader-start", cancelBoot, options);
	window.addEventListener("pagehide", cancelBoot, options);
	window.addEventListener("keydown", (event) => {
		if (event.key === "Escape") cancelBoot();
	}, options);
})();
