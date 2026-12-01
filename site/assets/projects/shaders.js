// Проекция одинакова для сетки сферы, линий орбит и экранных координат кнопок.
const projection = `
uniform vec3 uCamera;
uniform vec2 uOptics;

vec4 project(vec3 position) {
	vec3 local = position - uCamera;
	float depth = -local.z;
	return vec4(local.x * uOptics.x, local.y * uOptics.y, depth - 0.28, depth);
}`;

export const sphereVertex = `#version 300 es
layout(location = 0) in vec3 aVertex;
uniform vec3 uCenter;
uniform float uRadius;
out vec3 vNormal;
out vec3 vPosition;
${projection}

void main() {
	vNormal = aVertex;
	vPosition = uCenter + aVertex * uRadius;
	gl_Position = project(vPosition);
}`;

export const sphereFragment = `#version 300 es
precision highp float;
uniform vec3 uCamera;
uniform float uTime;
uniform float uCore;
uniform float uLight;
uniform float uSeed;
uniform float uAccent;
uniform float uOpacity;
in vec3 vNormal;
in vec3 vPosition;
out vec4 pixel;

float hash(vec3 p) {
	p = fract(p * 0.3183099 + vec3(0.13, 0.37, 0.71));
	p *= 17.0;
	return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 p) {
	vec3 i = floor(p);
	vec3 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(
		mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
		mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
		f.z
	);
}

float turbulence(vec3 p) {
	return noise(p) * 0.58 + noise(p * 2.16 + 7.0) * 0.28 + noise(p * 4.62 - 9.0) * 0.14;
}

void main() {
	vec3 normal = normalize(vNormal);
	vec3 view = normalize(uCamera - vPosition);
	float rotation = uTime * 0.11 + uSeed;
	vec3 q = normal;
	q.xz = mat2(cos(rotation), -sin(rotation), sin(rotation), cos(rotation)) * q.xz;
	vec3 drift = vec3(uTime * 0.16, -uTime * 0.06, uSeed);
	float cloud = turbulence(q * 3.4 + drift);
	float ridges = turbulence(q * 7.5 + cloud * 3.8 - drift * 0.66);
	float texture = turbulence(q * 21.0 + ridges * 3.9);
	float stream = exp(-abs(ridges - 0.54 + 0.105 * sin(q.y * 11.0 + cloud * 8.0)) * 29.0);
	float threads = stream * smoothstep(0.26, 0.73, texture);
	float facing = max(dot(normal, view), 0.0);
	float rim = pow(1.0 - facing, 3.1);
	float key = max(dot(normal, normalize(vec3(-0.49, 0.72, 0.82))), 0.0);
	float light = key * 0.55 + 0.45;
	vec3 seaShadow = mix(vec3(0.018, 0.13, 0.15), vec3(0.027, 0.20, 0.21), uLight);
	vec3 sunShadow = mix(vec3(0.36, 0.078, 0.013), vec3(0.42, 0.13, 0.020), uLight);
	vec3 sea = mix(vec3(0.11, 0.66, 0.54), vec3(0.12, 0.57, 0.46), uLight);
	vec3 gold = mix(vec3(1.0, 0.64, 0.17), vec3(0.98, 0.53, 0.11), uLight);
	vec3 shadow = mix(seaShadow, sunShadow, uCore);
	vec3 plasma = mix(sea, gold, uCore);
	vec3 crest = mix(vec3(0.59, 0.98, 0.88), vec3(1.0, 0.91, 0.54), uCore);
	vec3 body = mix(shadow, plasma, smoothstep(0.14, 0.75, cloud * 0.55 + texture * 0.45));
	body *= mix(0.67, 1.12, light);
	body += crest * (threads * (0.25 + 0.22 * uCore) + rim * (0.28 + uAccent * 0.22));
	body += plasma * stream * (0.15 + uAccent * 0.19);
	body += crest * pow(key, 17.0) * (0.11 + texture * 0.13);
	pixel = vec4(body, uOpacity);
}`;

export const fieldVertex = `#version 300 es
layout(location = 0) in vec3 aVertex;
uniform float uPointSize;
${projection}

void main() {
	gl_Position = project(aVertex);
	gl_PointSize = uPointSize * (1.0 + float(gl_VertexID % 5 == 0) * 0.8);
}`;

export const fieldFragment = `#version 300 es
precision highp float;
uniform vec4 uColor;
uniform float uPoints;
out vec4 pixel;

void main() {
	float alpha = uColor.a;
	if (uPoints > 0.5) {
		float r = length(gl_PointCoord - 0.5) * 2.0;
		alpha *= 1.0 - smoothstep(0.1, 1.0, r);
	}
	pixel = vec4(uColor.rgb, alpha);
}`;

export const haloVertex = `#version 300 es
layout(location = 0) in vec3 aVertex;
uniform vec3 uCenter;
uniform float uRadius;
out vec2 vPlane;
${projection}
void main() {
	vPlane = aVertex.xy;
	gl_Position = project(uCenter + vec3(vPlane * uRadius, 0.0));
}`;

export const haloFragment = `#version 300 es
precision mediump float;
in vec2 vPlane;
uniform vec4 uColor;
out vec4 pixel;

void main() {
	float r = length(vPlane);
	float glow = exp(-max(0.0, r - 0.45) * 8.1) * (1.0 - smoothstep(0.70, 1.0, r));
	pixel = vec4(uColor.rgb, uColor.a * glow);
}`;
