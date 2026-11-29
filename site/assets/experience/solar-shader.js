// Солнце строится из проекции фотосферы, мелкой грануляции и короны.
export const solarShader = `
vec3 solarSurface(vec2 uv, float time) {
	float zoom = mix(0.24, 0.92, smoothstep(0.0, 1.0, time));
	vec2 p = (uv - vec2(0.018 * sin(time * 3.0), 0.025)) / zoom;
	float radius = length(p);
	vec2 axis = p / max(radius, 0.001);
	float z = sqrt(max(0.0, 1.0 - radius * radius));
	vec3 sphere = vec3(p, z);
	vec2 surface = sphere.xy + vec2(0.18, -0.12) * sphere.z;
	float convection = fbm(surface * 10.0 + vec2(time * 1.55, -time * 0.6));
	float mottling = fbm(surface * 49.0 + vec2(convection * 4.4, z * 2.4));
	float grains = noise(surface * 143.0 + vec2(z * 7.5, convection * 13.0));
	float heat = smoothstep(0.19, 0.79, convection * 0.48 + mottling * 0.35 + grains * 0.17);
	vec3 plasma = mix(vec3(0.88, 0.32, 0.115), vec3(1.0, 0.91, 0.64), heat * 0.86 + z * 0.14);
	plasma = mix(plasma, vec3(1.0, 0.71, 0.40), pow(1.0 - z, 2.4) * 0.55);
	float disk = 1.0 - smoothstep(0.996, 1.006, radius);
	float rim = exp(-abs(radius - 1.005) * 81.0);

	float height = max(0.0, radius - 1.0);
	float stream = fbm(axis * 17.0 + vec2(height * 8.0, time * 0.95));
	float spicules = noise(axis * 63.0 + vec2(height * 11.0, -time * 2.0));
	float plume = pow(stream, 3.0) * exp(-height * (4.3 + spicules * 7.0));
	float thread = smoothstep(0.52, 0.78, spicules) * exp(-height * 22.0);
	float halo = exp(-height * 3.4) * 0.19 + plume * 0.88 + thread * 0.16;
	vec3 sky = vec3(0.9608, 0.9647, 0.9804);
	vec3 corona = mix(sky, vec3(1.0, 0.625, 0.31), min(0.68, halo));
	corona = mix(corona, vec3(1.0, 0.85, 0.63), rim * 0.53);
	return mix(corona, plasma, disk);
}`;
