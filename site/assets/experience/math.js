export function clamp(value, min = 0, max = 1) {
	return Math.max(min, Math.min(max, value));
}

export function segment(value, start, end) {
	return clamp((value - start) / (end - start));
}

export function smooth(value, start = 0, end = 1) {
	const t = segment(value, start, end);
	return t * t * (3 - 2 * t);
}

export function mix(a, b, t) {
	return a + (b - a) * t;
}

export function randomSequence(seed) {
	return () => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	};
}
