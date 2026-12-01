export function clamp(value) {
	return Math.max(0, Math.min(1, value));
}

export function smooth(value) {
	const t = clamp(value);
	return t * t * (3 - 2 * t);
}

function randomSequence(seed) {
	return () => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	};
}

function edgeNoise(y) {
	return 5 * Math.sin(y * 0.19) + 3 * Math.sin(y * 0.51 + 2) + 1.5 * Math.sin(y * 1.07);
}

export function createLetterField(canvas) {
	const context = canvas.getContext("2d");
	const mask = document.createElement("canvas");
	const source = mask.getContext("2d", { willReadFrequently: true });
	if (!context || !source) return null;

	const word = "NORDYY";
	let width, height, font, spacing, left, right, letters, points, textColor, accent;

	function resize() {
		width = Math.max(1, canvas.clientWidth);
		height = Math.max(1, canvas.clientHeight);
		const ratio = Math.min(window.devicePixelRatio || 1, 1.65);
		canvas.width = Math.round(width * ratio);
		canvas.height = Math.round(height * ratio);
		context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
		const styles = getComputedStyle(canvas);
		textColor = styles.getPropertyValue("--preloader-text").trim() || "#F0F3FA";
		accent = styles.getPropertyValue("--preloader-accent").trim() || "#8B9CFF";
		font = Math.min(144, width * 0.15, height * 0.27);
		spacing = font * 0.105;
		mask.width = width;
		mask.height = height;
		source.font = `850 ${font}px system-ui, sans-serif`;
		source.textBaseline = "middle";
		const widths = Array.from(word, letter => source.measureText(letter).width);
		const total = widths.reduce((sum, value) => sum + value, 0) + spacing * 5;
		left = (width - total) / 2;
		right = left + total;
		letters = [];
		let x = left;
		for (let i = 0; i < word.length; i++) {
			letters.push({ letter: word[i], x, width: widths[i] });
			x += widths[i] + spacing;
		}
		source.fillStyle = textColor;
		for (const letter of letters) source.fillText(letter.letter, letter.x, height / 2);
		const startX = Math.max(0, Math.floor(left - 4));
		const startY = Math.max(0, Math.floor(height / 2 - font));
		const readWidth = Math.max(1, Math.min(width, Math.ceil(right + 4)) - startX);
		const readHeight = Math.max(1, Math.min(height, Math.ceil(height / 2 + font)) - startY);
		const pixels = source.getImageData(startX, startY, readWidth, readHeight).data;
		const random = randomSequence(6624);
		const step = font > 105 ? 3 : 2;
		points = [];
		for (let y = startY; y < startY + readHeight; y += step) {
			for (let x = startX; x < startX + readWidth; x += step) {
				const alpha = pixels[((y - startY) * readWidth + x - startX) * 4 + 3] / 255;
				if (alpha < 0.32) continue;
				points.push({
					x, y, alpha,
					at: clamp((right + 12 + edgeNoise(y) - x) / (right - left + 24)),
					vx: (0.12 + random() * 0.27) * Math.min(width, 900),
					vy: -(0.035 + random() * 0.14) * Math.min(height, 700),
					curve: (random() - 0.5) * 44,
					radius: 0.4 + random() * 1.25,
					life: 320 + random() * 340,
					accent: random() > 0.45,
				});
			}
		}
	}

	function type(count, dot = false) {
		context.clearRect(0, 0, width, height);
		context.font = `850 ${font}px system-ui, sans-serif`;
		context.textBaseline = "middle";
		context.fillStyle = textColor;
		for (let i = 0; i < count; i++) context.fillText(letters[i].letter, letters[i].x, height / 2);
		if (dot) {
			context.fillStyle = accent;
			context.fillText(".", right + spacing, height / 2);
		}
	}

	function dissolve(elapsed, sweep) {
		context.clearRect(0, 0, width, height);
		const progress = clamp(elapsed / sweep);
		const front = right + 12 - progress * (right - left + 24);
		if (progress < 1) {
			context.save();
			context.beginPath();
			context.moveTo(0, 0);
			for (let y = 0; y <= height; y += 2) context.lineTo(front + edgeNoise(y), y);
			context.lineTo(front + edgeNoise(height), height);
			context.lineTo(0, height);
			context.closePath();
			context.clip();
			context.drawImage(mask, 0, 0);
			context.restore();
		}
		for (const point of points) {
			const age = elapsed - point.at * sweep;
			if (age < 0 || age >= point.life) continue;
			const t = age / point.life;
			const travel = 1 - (1 - t) ** 1.7;
			context.globalAlpha = point.alpha * (1 - t) ** 1.45;
			context.fillStyle = point.accent ? accent : textColor;
			context.beginPath();
			context.arc(point.x + point.vx * travel, point.y + point.vy * travel + point.curve * Math.sin(travel * Math.PI), point.radius * (1 - 0.58 * t), 0, Math.PI * 2);
			context.fill();
		}
		context.globalAlpha = 1;
	}

	resize();
	return { resize, type, dissolve };
}
