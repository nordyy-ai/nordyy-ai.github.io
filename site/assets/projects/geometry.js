const TAU = Math.PI * 2;

export const INITIAL_CAMERA = { x: 0, y: 0, z: 9 };
export const CORE_RADIUS = 1.57;

export function createOrbits(count) {
	const planes = [
		[0.63, -0.29, 4.77, 0.24],
		[1.02, 0.27, 4.12, 0.21],
		[-0.74, 0.42, 4.49, 0.27],
		[0.94, -0.05, 5.18, 0.19],
	];
	return Array.from({ length: count }, (_, index) => {
		const [inclination, rotation, radius, speed] = planes[index % planes.length];
		return { inclination, rotation, radius, speed, phase: 0.63 + index * TAU / count };
	});
}

export function pointOnOrbit(orbit, angle) {
	const x = Math.cos(angle) * orbit.radius;
	const y = Math.sin(angle) * orbit.radius * Math.cos(orbit.inclination) * 0.49;
	const z = Math.sin(angle) * orbit.radius * Math.sin(orbit.inclination);
	const c = Math.cos(orbit.rotation);
	const s = Math.sin(orbit.rotation);
	return [x * c - y * s, x * s + y * c, z];
}

export function screenProjection(point, radius, camera, width, height, focal) {
	const depth = camera.z - point[2];
	const scale = height * focal / (2 * depth);
	return {
		x: width / 2 + (point[0] - camera.x) * scale,
		y: height / 2 - (point[1] - camera.y) * scale,
		radius: radius * scale,
		depth,
	};
}

export function makeSphere() {
	const vertices = [];
	const indices = [];
	const longitude = 80;
	const latitude = 46;
	for (let row = 0; row <= latitude; row++) {
		const theta = row * Math.PI / latitude;
		for (let column = 0; column <= longitude; column++) {
			const phi = column * TAU / longitude;
			vertices.push(Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi));
			if (!row || !column) continue;
			const at = row * (longitude + 1) + column;
			const a = at - longitude - 2;
			const b = at - longitude - 1;
			indices.push(a, at, b, a, at - 1, at);
		}
	}
	return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

export function orbitVertices(orbit) {
	const points = [];
	for (let index = 0; index < 180; index++) points.push(...pointOnOrbit(orbit, index * TAU / 180));
	return new Float32Array(points);
}

export function starVertices() {
	const points = [];
	let seed = 9847;
	function random() {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed / 4294967296;
	}
	for (let index = 0; index < 460; index++) {
		points.push((random() - 0.5) * 48, (random() - 0.5) * 21, -2 - random() * 13);
	}
	return new Float32Array(points);
}
