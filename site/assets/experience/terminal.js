import { clamp, segment, smooth } from "./math.js";

export function createTerminal(root) {
	const command = root.querySelector("#command");
	const cursor = root.querySelector("#cursor");
	const loading = root.querySelector("#loading");
	const bar = root.querySelector("#loading-bar");
	const file = root.querySelector("#file");
	const logs = ["#log1", "#log2", ".progress-track", "#log3", "#file"].map(selector => root.querySelector(selector));
	if (!command || !cursor || !loading || !bar || !file || logs.some(log => !log)) return null;
	let time = 0;
	let direction = 0;
	let previous = 0;
	function render(opacity = 1) {
		root.style.opacity = String(smooth(time, 0, 0.09) * opacity);
		command.textContent = "open project".slice(0, Math.floor(segment(time, 0.10, 0.40) * 12));
		cursor.style.opacity = time > 0.42 ? "0" : "1";
		const value = segment(time, 0.49, 0.78);
		loading.textContent = `${Math.round(value * 100)}%`;
		bar.style.width = `${value * 100}%`;
		const starts = [0.41, 0.47, 0.47, 0.79, 0.86];
		logs.forEach((log, index) => log.style.opacity = String(smooth(time, starts[index], starts[index] + 0.045)));
	}
	function seek(value) {
		time = clamp(value);
		direction = 0;
		previous = 0;
	}
	function play(nextDirection) {
		if (direction === nextDirection) return;
		direction = nextDirection;
		previous = 0;
	}
	function tick(now) {
		const elapsed = previous ? Math.min((now - previous) / 1000, 0.08) : 0;
		previous = now;
		time = clamp(time + elapsed * direction / 4.2);
		if (time === 0 && direction < 0 || time === 1 && direction > 0) direction = 0;
		render();
		return direction !== 0;
	}
	function origin(stage) {
		const a = file.getBoundingClientRect();
		const b = stage.getBoundingClientRect();
		return { x: a.left + a.width / 2 - b.left, y: a.top + a.height / 2 - b.top };
	}
	return { render, seek, play, tick, origin, get time() { return time; } };
}
