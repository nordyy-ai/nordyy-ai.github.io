import { clamp, randomSequence, smooth, segment } from "./math.js";
import { horizonFragment } from "./horizon-shader.js";

export const APPROACH_START = 0.66;

const DARK_BACKGROUND = [8 / 255, 10 / 255, 18 / 255];
const LIGHT_BACKGROUND = [245 / 255, 246 / 255, 250 / 255];
const vertex = `
attribute vec3 aScatter, aNetwork, aDisk;
attribute float aSize, aSeed;
uniform float uProgress, uAspect, uRatio, uPoints, uLight;
varying vec3 vColor;
varying float vAlpha;
void main() {
	float t = uProgress;
	float assemble = smoothstep(0.02, 0.27, t);
	float collapse = smoothstep(0.45, 0.65, t);
	float disk = smoothstep(0.55, 0.72, t);
	vec3 p = mix(aScatter, aNetwork, assemble);
	float spin = 0.20 + 2.15 * t + collapse * 3.6;
	p.xz = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * p.xz;
	float tilt = -0.22 + 0.30 * sin(t * 5.0);
	p.yz = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * p.yz;
	p *= 1.0 - 0.95 * collapse;
	vec3 ring = aDisk;
	float a = t * 7.0;
	ring.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * ring.xz;
	ring.yz = mat2(0.24, -0.97077, 0.97077, 0.24) * ring.yz;
	ring.xy = mat2(0.98, 0.199, -0.199, 0.98) * ring.xy;
	p = mix(p, ring, disk);
	float depth = max(1.0, 4.8 - p.z - 0.74 * smoothstep(0.18, 0.44, t)
		- 0.26 * smoothstep(0.7, 1.0, t));
	float scale = 2.4 / depth;
	gl_Position = vec4(p.x * scale / uAspect, p.y * scale, 0.0, 1.0);
	gl_PointSize = clamp(aSize * scale * uRatio * (1.0 + collapse * 0.5), 1.0, 40.0);
	float pulse = pow(0.5 + 0.5 * sin(aSeed * 40.0 - t * 70.0), 8.0);
	vec3 cold = mix(vec3(0.25,0.39,0.93), vec3(0.76,0.86,1.0), aSeed);
	vec3 day = mix(vec3(0.24, 0.29, 0.70), vec3(0.49, 0.58, 0.87), aSeed);
	vec3 warm = mix(vec3(1.0, 0.52, 0.22), vec3(0.86, 0.41, 0.19), uLight);
	vColor = mix(mix(cold, day, uLight) + pulse * mix(0.4, 0.1, uLight), warm, collapse);
	vAlpha = (0.34 + aSeed * 0.66) * clamp(4.6 / depth, 0.35, 1.0) * (1.0 - smoothstep(0.70,0.82,t));
	if (uPoints < 0.5) vAlpha *= smoothstep(0.12,0.28,t) * (1.0-collapse) * 0.29;
}`;
const fragment = `
precision highp float;
uniform float uPoints, uLight;
varying vec3 vColor;
varying float vAlpha;
void main() {
	float a = vAlpha;
	vec3 col = vColor;
	if (uPoints > 0.5) {
		float r = length(gl_PointCoord - 0.5) * 2.0;
		a *= exp(-r*r*4.1) * (1.0 - smoothstep(0.65,1.0,r));
		col += exp(-r*r*18.0) * mix(0.45, 0.08, uLight);
	}
	gl_FragColor = vec4(col, a);
}`;
const screenVertex = `attribute vec2 aPosition; void main() { gl_Position=vec4(aPosition,0.0,1.0); }`;

function compile(gl, type, source) {
	const shader = gl.createShader(type);
	const isVertex = type === gl.VERTEX_SHADER;
	const body = source.replaceAll("attribute ", "in ")
		.replaceAll("varying ", isVertex ? "out " : "in ")
		.replaceAll("gl_FragColor", "fragmentColor");
	gl.shaderSource(shader, `#version 300 es
${isVertex ? "" : "out highp vec4 fragmentColor;\n"}${body}`);
	gl.compileShader(shader);
	if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
	return shader;
}

function program(gl, vs, fs) {
	const p = gl.createProgram();
	const v = compile(gl, gl.VERTEX_SHADER, vs);
	const f = compile(gl, gl.FRAGMENT_SHADER, fs);
	gl.attachShader(p, v);
	gl.attachShader(p, f);
	gl.linkProgram(p);
	gl.deleteShader(v);
	gl.deleteShader(f);
	if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
	return p;
}

function geometry(count) {
	const random = randomSequence(6624);
	const points = [];
	const edges = [];
	for (let i = 0; i < count; i++) {
		const y = 1 - 2 * (i + 0.5) / count;
		const arm = i % 7;
		const radius = 0.16 + (1.05 + 0.40 * Math.sin(arm * 2.4) ** 2) * Math.cbrt(random());
		const r = Math.sqrt(1 - y * y) * radius;
		const a = i * 2.39996323;
		const diskRadius = 0.37 + 1.9 * Math.pow(random(), 1.6);
		points.push({
			scatter: [(random() - 0.5) * 6, (random() - 0.5) * 3.8, (random() - 0.5) * 3],
			network: [
				r * Math.cos(a) + 0.34 * Math.cos(arm * 2.4) * radius,
				radius * y + 0.21 * Math.sin(arm * 1.9),
				r * Math.sin(a) + 0.34 * Math.sin(arm * 2.4) * radius,
			],
			disk: [Math.cos(a) * diskRadius, (random() - 0.5) * 0.04, Math.sin(a) * diskRadius],
			size: i % 23 === 0 ? 21 : 3 + random() * 7,
			seed: random(),
		});
	}
	// Рёбра распределяются по всей глубине модели. Поиск выполняется один раз при загрузке.
	for (let i = 0; i < count; i += 3) {
		const a = points[i].network;
		let nearest = -1;
		let next = -1;
		let firstDistance = 0.18;
		let secondDistance = 0.18;
		for (let j = i + 1; j < count; j++) {
			const b = points[j].network;
			const distance = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
			if (distance < firstDistance) {
				next = nearest;
				secondDistance = firstDistance;
				nearest = j;
				firstDistance = distance;
			} else if (distance < secondDistance) {
				next = j;
				secondDistance = distance;
			}
		}
		if (nearest !== -1) edges.push(points[i], points[nearest]);
		if (next !== -1 && i % 2 === 0) edges.push(points[i], points[next]);
	}
	return { points, edges };
}

function createBuffers(gl, p, items) {
	const arrays = { aScatter: [], aNetwork: [], aDisk: [], aSize: [], aSeed: [] };
	for (const item of items) {
		arrays.aScatter.push(...item.scatter);
		arrays.aNetwork.push(...item.network);
		arrays.aDisk.push(...item.disk);
		arrays.aSize.push(item.size);
		arrays.aSeed.push(item.seed);
	}
	return Object.entries(arrays).map(([name, data]) => {
		const buffer = gl.createBuffer();
		gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
		return { buffer, location: gl.getAttribLocation(p, name), size: name === "aSize" || name === "aSeed" ? 1 : 3 };
	});
}

export function createSpace(canvas) {
	const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
	if (!gl) throw new Error("WebGL недоступен");
	const particles = program(gl, vertex, fragment);
	const horizon = program(gl, screenVertex, horizonFragment);
	const g = geometry(innerWidth < 650 ? 1100 : 2650);
	const groups = [
		{ items: g.edges, mode: gl.LINES },
		{ items: g.points, mode: gl.POINTS },
	].map(group => ({ ...group, attributes: createBuffers(gl, particles, group.items) }));
	const screen = gl.createBuffer();
	gl.bindBuffer(gl.ARRAY_BUFFER, screen);
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
	const uniforms = (p, names) => Object.fromEntries(names.map(name => [name, gl.getUniformLocation(p, name)]));
	const h = uniforms(horizon, ["uResolution", "uProgress", "uOpacity", "uLight"]);
	const n = uniforms(particles, ["uProgress", "uAspect", "uRatio", "uPoints", "uLight"]);
	const position = gl.getAttribLocation(horizon, "aPosition");
	const maxAttributes = gl.getParameter(gl.MAX_VERTEX_ATTRIBS);
	function resetAttributes() {
		for (let i = 0; i < maxAttributes; i++) gl.disableVertexAttribArray(i);
	}
	function render(progress, light) {
		const ratio = Math.min(devicePixelRatio || 1, 1.2, 1100 / Math.max(1, canvas.clientWidth));
		const w = Math.max(1, Math.round(canvas.clientWidth * ratio));
		const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
		if (canvas.width !== w || canvas.height !== height) {
			canvas.width = w;
			canvas.height = height;
		}
		gl.viewport(0, 0, w, height);
		gl.clearColor(...(light ? LIGHT_BACKGROUND : DARK_BACKGROUND), 1);
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.enable(gl.BLEND);
		const t = clamp(progress);
		const darkness = smooth(t, 0.89, 1);
		const opacity = smooth(t, 0.58, 0.76) * (1 - darkness);
		if (opacity > 0.001) {
			gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
			gl.useProgram(horizon);
			resetAttributes();
			gl.bindBuffer(gl.ARRAY_BUFFER, screen);
			gl.enableVertexAttribArray(position);
			gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
			gl.uniform2f(h.uResolution, w, height);
			gl.uniform1f(h.uProgress, segment(t, APPROACH_START, 1));
			gl.uniform1f(h.uOpacity, opacity);
			gl.uniform1f(h.uLight, Number(light));
			gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		}
		if (t < 0.82) {
			gl.blendFunc(gl.SRC_ALPHA, light ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);
			gl.useProgram(particles);
			gl.uniform1f(n.uProgress, t);
			gl.uniform1f(n.uAspect, w / height);
			gl.uniform1f(n.uRatio, ratio);
			gl.uniform1f(n.uLight, Number(light));
			for (const group of groups) {
				resetAttributes();
				for (const a of group.attributes) {
					if (a.location < 0) continue;
					gl.bindBuffer(gl.ARRAY_BUFFER, a.buffer);
					gl.enableVertexAttribArray(a.location);
					gl.vertexAttribPointer(a.location, a.size, gl.FLOAT, false, 0, 0);
				}
				gl.uniform1f(n.uPoints, group.mode === gl.POINTS ? 1 : 0);
				gl.drawArrays(group.mode, 0, group.items.length);
			}
		}
	}
	function dispose() {
		for (const group of groups) for (const a of group.attributes) gl.deleteBuffer(a.buffer);
		gl.deleteBuffer(screen);
		gl.deleteProgram(particles);
		gl.deleteProgram(horizon);
	}
	return { render, dispose };
}
