const search = document.querySelector("[data-archive-search]");
const empty = document.querySelector("[data-project-empty]");
const input = search.querySelector("input");
const locale = document.documentElement.lang;
const records = [...document.querySelectorAll("[data-dossier]")].map((link) => ({
	item: link.closest("li"),
	text: link.textContent.toLocaleLowerCase(locale).replace(/\s+/gu, " ").trim(),
}));

function filter() {
	const terms = input.value.toLocaleLowerCase(locale).trim().split(/\s+/u);
	let count = 0;
	for (const { item, text } of records) {
		const match = terms.every(term => text.includes(term));
		item.hidden = !match;
		if (match) count++;
	}
	empty.hidden = count > 0;
}

search.hidden = false;
input.addEventListener("input", filter);
window.addEventListener("pageshow", filter);
filter();
