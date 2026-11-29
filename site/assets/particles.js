function randomSequence(seed) {
	return () => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	};
}

export function createField(scene, canvas) {
	const context = canvas.getContext("2d");
	if (!context || !("IntersectionObserver" in window)) return null;

	const random = randomSequence(6624);
	const points = Array.from({ length: 74 }, (_, index) => ({
		x: random(),
		y: random(),
		vx: (random() - 0.5) * 0.028,
		vy: (random() - 0.5) * 0.026,
		radius: index % 11 === 0 ? 2.2 : 0.65 + random() * 0.85,
		alpha: 0.3 + random() * 0.5,
	}));
	const pointer = { x: -999, y: -999 };
	let width = 1;
	let height = 1;
	let pixelRatio = 1;
	let visible = false;
	let allowed = false;
	let light = false;
	let previous = 0;
	let frame = 0;

	function paint(time, moving) {
		const elapsed = previous ? Math.min((time - previous) / 1000, 0.04) : 0;
		previous = time;
		context.clearRect(0, 0, width, height);
		const total = width < 560 ? 34 : width < 1000 ? 53 : points.length;
		const linkDistance = width < 560 ? 71 : 111;
		const hitRadius = 118;

		for (let i = 0; i < total; i++) {
			const point = points[i];
			if (moving) {
				point.x = (point.x + point.vx * elapsed + 1) % 1;
				point.y = (point.y + point.vy * elapsed + 1) % 1;
			}
			const x = point.x * width;
			const y = point.y * height;
			const dx = x - pointer.x;
			const dy = y - pointer.y;
			const distance = Math.hypot(dx, dy);
			const shift = moving && distance < hitRadius ? 0.26 * (1 - distance / hitRadius) : 0;
			point.screenX = x + dx * shift;
			point.screenY = y + dy * shift;
		}

		const linkColor = light ? "69, 85, 184" : "139, 156, 255";
		context.lineWidth = 0.75;
		for (let i = 0; i < total; i++) {
			const a = points[i];
			for (let j = i + 1; j < total; j++) {
				const b = points[j];
				const d = Math.hypot(a.screenX - b.screenX, a.screenY - b.screenY);
				if (d >= linkDistance) continue;
				context.strokeStyle = `rgba(${linkColor}, ${(light ? 0.26 : 0.4) * (1 - d / linkDistance)})`;
				context.beginPath();
				context.moveTo(a.screenX, a.screenY);
				context.lineTo(b.screenX, b.screenY);
				context.stroke();
			}
		}

		context.fillStyle = light ? "#4555B8" : "#AEBEFF";
		for (let i = 0; i < total; i++) {
			const point = points[i];
			context.globalAlpha = point.alpha * (light ? 0.72 : 1);
			context.beginPath();
			context.arc(point.screenX, point.screenY, point.radius, 0, Math.PI * 2);
			context.fill();
		}
		context.globalAlpha = 1;
	}

	function shouldAnimate() {
		return visible && allowed && !document.hidden;
	}

	function tick(time) {
		frame = 0;
		if (!shouldAnimate()) return;
		paint(time, true);
		frame = requestAnimationFrame(tick);
	}

	function sync() {
		if (shouldAnimate()) {
			scene.dataset.ambient = "";
			if (!frame) {
				previous = 0;
				frame = requestAnimationFrame(tick);
			}
		} else {
			scene.removeAttribute("data-ambient");
			if (frame) cancelAnimationFrame(frame);
			frame = 0;
			previous = 0;
			if (!allowed) paint(0, false);
		}
	}

	function resize() {
		const nextRatio = Math.min(devicePixelRatio || 1, 1.6);
		const nextWidth = Math.max(1, scene.clientWidth);
		const nextHeight = Math.max(1, scene.clientHeight);
		if (nextWidth === width && nextHeight === height && nextRatio === pixelRatio) return;
		width = nextWidth;
		height = nextHeight;
		pixelRatio = nextRatio;
		canvas.width = Math.round(width * pixelRatio);
		canvas.height = Math.round(height * pixelRatio);
		context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
		paint(0, false);
	}

	function trackPointer(event) {
		if (!allowed || event.pointerType === "touch") return;
		const rect = scene.getBoundingClientRect();
		pointer.x = event.clientX - rect.left;
		pointer.y = event.clientY - rect.top;
	}

	function resetPointer() {
		pointer.x = -999;
		pointer.y = -999;
	}

	const intersection = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		sync();
	});
	intersection.observe(scene);
	const resizeObserver = "ResizeObserver" in window ? new ResizeObserver(resize) : null;
	if (resizeObserver) resizeObserver.observe(scene);
	else window.addEventListener("resize", resize);

	scene.addEventListener("pointermove", trackPointer, { passive: true });
	scene.addEventListener("pointerleave", resetPointer);
	document.addEventListener("visibilitychange", sync);
	resize();

	return {
		update(enabled) {
			allowed = enabled;
			light = document.documentElement.dataset.theme === "light";
			if (!frame) paint(0, false);
			sync();
		},
		dispose() {
			allowed = false;
			sync();
			intersection.disconnect();
			resizeObserver?.disconnect();
			window.removeEventListener("resize", resize);
			scene.removeEventListener("pointermove", trackPointer);
			scene.removeEventListener("pointerleave", resetPointer);
			document.removeEventListener("visibilitychange", sync);
		},
	};
}
