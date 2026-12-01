(() => {
	let alert;
	let timeout;
	let announce;

	function dismiss() {
		clearTimeout(timeout);
		cancelAnimationFrame(announce);
		if (!alert) return;
		alert.classList.remove("notice-visible");
		alert.textContent = "";
	}

	document.addEventListener("click", (event) => {
		const trigger = event.target?.closest?.("[data-feature-unavailable]");
		if (!trigger) return;
		event.preventDefault();
		if (!alert) {
			alert = document.createElement("div");
			alert.className = "unavailable-notice";
			alert.setAttribute("role", "alert");
			alert.setAttribute("aria-atomic", "true");
			document.body.append(alert);
		}
		dismiss();
		const russian = document.documentElement.lang === "ru";
		announce = requestAnimationFrame(() => {
			alert.textContent = trigger.dataset.featureUnavailable
				|| (russian ? "Функция пока недоступна" : "This feature is currently unavailable");
			alert.classList.add("notice-visible");
		});
		timeout = setTimeout(dismiss, 4500);
	});

	window.addEventListener("pagehide", dismiss);
})();
