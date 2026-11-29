import { mix, randomSequence, smooth } from "./math.js";

function drawIcon(context, bounds, element, icons) {
	const id = element.querySelector("use").getAttribute("href").split("#").at(-1);
	const symbol = icons?.getElementById(id);
	if (!symbol) return;
	const rect = element.getBoundingClientRect();
	context.save();
	context.translate(rect.left - bounds.left, rect.top - bounds.top);
	context.scale(rect.width / 24, rect.height / 24);
	context.strokeStyle = "white";
	context.lineWidth = 1.65;
	context.lineCap = "round";
	context.lineJoin = "round";
	for (const path of symbol.querySelectorAll("path")) context.stroke(new Path2D(path.getAttribute("d")));
	for (const circle of symbol.querySelectorAll("circle")) {
		context.beginPath();
		context.arc(Number(circle.getAttribute("cx")), Number(circle.getAttribute("cy")), Number(circle.getAttribute("r")), 0, 2 * Math.PI);
		context.stroke();
	}
	context.restore();
}

// Координаты слов берутся из фактической вёрстки, включая переносы строк.
function drawTextMask(context, stage, panel, icons) {
	const bounds = stage.getBoundingClientRect();
	context.clearRect(0, 0, context.canvas.width, context.canvas.height);
	context.fillStyle = "white";
	context.textBaseline = "alphabetic";
	const elements = panel.matches("[data-ink]") ? [panel] : panel.querySelectorAll("[data-ink]");
	for (const element of elements) {
		if (element instanceof SVGElement) {
			drawIcon(context, bounds, element, icons);
			continue;
		}
		const style = getComputedStyle(element);
		context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
		const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
		while (walker.nextNode()) {
			const node = walker.currentNode;
			for (const match of node.textContent.matchAll(/\S+/gu)) {
				const range = document.createRange();
				range.setStart(node, match.index);
				range.setEnd(node, match.index + match[0].length);
				const rect = range.getBoundingClientRect();
				const metrics = context.measureText(match[0]);
				const baseline = rect.top - bounds.top + (rect.height + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
				context.fillText(match[0], rect.left - bounds.left, baseline, rect.width);
			}
		}
	}
}

function particleSprite(color) {
	const sprite = document.createElement("canvas");
	sprite.width = sprite.height = 16;
	const context = sprite.getContext("2d");
	const glow = context.createRadialGradient(8, 8, 0, 8, 8, 8);
	glow.addColorStop(0, color);
	glow.addColorStop(0.3, color);
	glow.addColorStop(1, "transparent");
	context.fillStyle = glow;
	context.fillRect(0, 0, 16, 16);
	return sprite;
}

export function createReconstruction(canvas, stage, panels) {
	const context = canvas.getContext("2d");
	const mask = document.createElement("canvas");
	const maskContext = mask.getContext("2d", { willReadFrequently: true });
	const groups = new Map();
	const darkSprite = particleSprite("#C8D4FF");
	const lightSprite = particleSprite("#4555B8");
	let width = 1;
	let height = 1;
	function rebuild(icons) {
		width = Math.max(1, Math.round(stage.clientWidth));
		height = Math.max(1, Math.round(stage.clientHeight));
		const ratio = Math.min(devicePixelRatio || 1, 1.5);
		canvas.width = Math.round(width * ratio);
		canvas.height = Math.round(height * ratio);
		context.setTransform(ratio, 0, 0, ratio, 0, 0);
		mask.width = width;
		mask.height = height;
		for (const panel of panels) {
			drawTextMask(maskContext, stage, panel, icons);
			const data = maskContext.getImageData(0, 0, width, height).data;
			const random = randomSequence(6624 + panel.id.length);
			const points = [];
			const step = panel.classList.contains("focus-item") ? 2 : 3;
			for (let y = 0; y < height; y += step) {
				for (let x = 0; x < width; x += step) {
					if (data[(y * width + x) * 4 + 3] < 110) continue;
					points.push({ x, y, seed: random(), angle: random() * Math.PI * 2, delay: random() * 0.18 });
				}
			}
			const stride = Math.max(1, Math.ceil(points.length / 8200));
			groups.set(panel, points.filter((_, index) => index % stride === 0));
		}
	}
	function clear() {
		context.clearRect(0, 0, width, height);
	}
	function render(panel, progress, origin, fadeOut = 0) {
		const points = groups.get(panel) || [];
		const sprite = document.documentElement.dataset.theme === "light" ? lightSprite : darkSprite;
		const fade = smooth(progress, 0.74, 1);
		panel.style.opacity = String(fade * (1 - fadeOut));
		panel.style.pointerEvents = fade > 0.99 && fadeOut < 0.01 ? "auto" : "none";
		const alpha = smooth(progress, 0, 0.22) * (1 - fade) * (1 - fadeOut);
		if (alpha <= 0.001) return;
		for (const point of points) {
			const p = smooth(progress, point.delay, 0.80 + point.delay);
			if (p === 0) continue;
			const spread = Math.sin(Math.PI * p) ** 2 * (14 + point.seed * Math.min(width, height) * 0.17);
			const x = mix(origin.x, point.x, p) + Math.cos(point.angle) * spread;
			const y = mix(origin.y, point.y, p) + Math.sin(point.angle) * spread;
			context.globalAlpha = alpha * smooth(p, 0, 0.15) * (0.54 + point.seed * 0.46);
			const size = 2.3 + point.seed * 2.4;
			context.drawImage(sprite, x - size / 2, y - size / 2, size, size);
		}
		context.globalAlpha = 1;
	}
	function sparks(origin, time) {
		const p = smooth(time);
		const strength = Math.sin(p * Math.PI);
		if (strength <= 0.001) return;
		const random = randomSequence(941);
		const sprite = document.documentElement.dataset.theme === "light" ? lightSprite : darkSprite;
		for (let i = 0; i < 60; i++) {
			const a = random() * Math.PI * 2;
			const r = (15 + random() * 80) * p;
			context.globalAlpha = strength * (0.25 + random() * 0.55);
			context.drawImage(sprite, origin.x + Math.cos(a) * r, origin.y + Math.sin(a) * r, 4, 4);
		}
		context.globalAlpha = 1;
	}
	return { rebuild, clear, render, sparks };
}
