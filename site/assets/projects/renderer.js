import { makeSphere, orbitVertices, starVertices } from "./geometry.js";
import { fieldFragment, fieldVertex, haloFragment, haloVertex, sphereFragment, sphereVertex } from "./shaders.js";

function compile(gl, kind, source) {
	const shader = gl.createShader(kind);
	gl.shaderSource(shader, source);
	gl.compileShader(shader);
	if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
	const error = gl.getShaderInfoLog(shader);
	gl.deleteShader(shader);
	throw new Error(error);
}

export function createRenderer(canvas, orbits) {
	const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
	if (!gl) return null;
	const programs = [];
	const buffers = [];
	const arrays = [];

	function program(vertex, fragment, names) {
		const value = gl.createProgram();
		programs.push(value);
		const shaders = [];
		try {
			shaders.push(compile(gl, gl.VERTEX_SHADER, vertex));
			shaders.push(compile(gl, gl.FRAGMENT_SHADER, fragment));
			shaders.forEach(shader => gl.attachShader(value, shader));
			gl.linkProgram(value);
			if (!gl.getProgramParameter(value, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(value));
		} finally {
			shaders.forEach(shader => gl.deleteShader(shader));
		}
		const uniforms = Object.fromEntries(names.map(name => [name, gl.getUniformLocation(value, name)]));
		return { value, uniforms };
	}

	function buffer(target, data) {
		const value = gl.createBuffer();
		buffers.push(value);
		gl.bindBuffer(target, value);
		gl.bufferData(target, data, gl.STATIC_DRAW);
	}

	function geometry(vertices, indices) {
		const vao = gl.createVertexArray();
		arrays.push(vao);
		gl.bindVertexArray(vao);
		buffer(gl.ARRAY_BUFFER, vertices);
		gl.enableVertexAttribArray(0);
		gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
		if (indices) buffer(gl.ELEMENT_ARRAY_BUFFER, indices);
		gl.bindVertexArray(null);
		return { vao, count: indices?.length ?? vertices.length / 3 };
	}

	function dispose() {
		for (const item of arrays) gl.deleteVertexArray(item);
		for (const item of buffers) gl.deleteBuffer(item);
		for (const item of programs) gl.deleteProgram(item);
	}

	try {
		const view = ["uCamera", "uOptics"];
		const sphere = program(sphereVertex, sphereFragment, [
			...view, "uCenter", "uRadius", "uTime", "uCore", "uLight", "uSeed", "uAccent", "uOpacity",
		]);
		const field = program(fieldVertex, fieldFragment, [...view, "uPointSize", "uColor", "uPoints"]);
		const halo = program(haloVertex, haloFragment, [...view, "uCenter", "uRadius", "uColor"]);
		const mesh = makeSphere();
		const sphereMesh = geometry(mesh.vertices, mesh.indices);
		const stars = geometry(starVertices());
		const paths = orbits.map(orbit => geometry(orbitVertices(orbit)));
		const haloMesh = geometry(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]));

		function applyView(program, camera, aspect, focal) {
			gl.useProgram(program.value);
			const u = program.uniforms;
			gl.uniform3f(u.uCamera, camera.x, camera.y, camera.z);
			gl.uniform2f(u.uOptics, focal / aspect, focal);
			return u;
		}

		function draw(frame) {
			const { width, height, focal, camera, objects, time, travel, light } = frame;
			const ratio = Math.min(devicePixelRatio || 1, width < 650 ? 1.25 : 1.5, 1440 / width);
			const pixelsWide = Math.max(1, Math.round(width * ratio));
			const pixelsHigh = Math.max(1, Math.round(height * ratio));
			if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
				canvas.width = pixelsWide;
				canvas.height = pixelsHigh;
			}
			const aspect = width / height;
			gl.viewport(0, 0, pixelsWide, pixelsHigh);
			gl.clearColor(0, 0, 0, 0);
			gl.depthMask(true);
			gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
			gl.enable(gl.DEPTH_TEST);
			gl.enable(gl.BLEND);
			gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
			const u = applyView(sphere, camera, aspect, focal);
			gl.bindVertexArray(sphereMesh.vao);
			gl.uniform1f(u.uTime, time);
			gl.uniform1f(u.uLight, Number(light));
			for (const object of objects) {
				gl.uniform3fv(u.uCenter, object.point);
				gl.uniform1f(u.uRadius, object.radius);
				gl.uniform1f(u.uCore, Number(object.core));
				gl.uniform1f(u.uSeed, object.seed);
				gl.uniform1f(u.uAccent, object.accent);
				gl.uniform1f(u.uOpacity, object.opacity);
				if (object.opacity > 0.02) gl.drawElements(gl.TRIANGLES, sphereMesh.count, gl.UNSIGNED_SHORT, 0);
			}

			gl.depthMask(false);
			const f = applyView(field, camera, aspect, focal);
			gl.uniform1f(f.uPointSize, Math.max(ratio * 1.55, 1));
			gl.uniform1f(f.uPoints, 1);
			gl.uniform4f(f.uColor, ...(light ? [0.31, 0.41, 0.66] : [0.67, 0.78, 1]), 0.62 * (1 - travel));
			gl.bindVertexArray(stars.vao);
			gl.drawArrays(gl.POINTS, 0, stars.count);
			gl.uniform1f(f.uPoints, 0);
			gl.uniform4f(f.uColor, ...(light ? [0.16, 0.43, 0.40] : [0.35, 0.72, 0.66]), 0.34 * (1 - travel));
			for (const path of paths) {
				gl.bindVertexArray(path.vao);
				gl.drawArrays(gl.LINE_LOOP, 0, path.count);
			}

			const h = applyView(halo, camera, aspect, focal);
			gl.bindVertexArray(haloMesh.vao);
			for (const object of objects) {
				gl.uniform3fv(h.uCenter, object.point);
				gl.uniform1f(h.uRadius, object.radius * 1.65);
				const glow = object.core ? 0.44 : 0.31 + object.accent * 0.30;
				const haloColor = object.core ? [1.0, 0.58, 0.16] : [0.23, 0.83, 0.70];
				gl.uniform4f(h.uColor, ...haloColor, glow * object.opacity);
				if (object.opacity > 0.02) gl.drawArrays(gl.TRIANGLE_STRIP, 0, haloMesh.count);
			}
			gl.bindVertexArray(null);
		}

		return { draw, dispose };
	} catch (error) {
		dispose();
		throw error;
	}
}
