import { solarShader } from "./solar-shader.js";

// Адаптация шейдера из ранее подготовленного NORDYY Scroll Lab.
export const horizonFragment = `
precision highp float;
uniform vec2 uResolution;
uniform float uProgress;
uniform float uOpacity;
uniform float uLight;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p) {
	vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
	return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
float fbm(vec2 p) { float v=0.0,a=0.5; for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.03+9.1;a*=0.5;}return v; }
${solarShader}
void main() {
	vec2 uv=(gl_FragCoord.xy-0.5*uResolution)/uResolution.y;
	if (uLight > 0.5) {
		gl_FragColor = vec4(solarSurface(uv, uProgress), uOpacity);
		return;
	}
	vec2 q=uv/mix(0.68,5.1,smoothstep(0.0,1.0,uProgress));
	float angle=mix(-0.20,0.13,uProgress);
	q=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*q;
	float r=length(q), theta=atan(q.y,q.x), hole=0.128;
	vec2 warped=q+q*(0.018/max(r*r,0.007));
	warped += vec2(-q.y, q.x) * 0.005 / max(r*r, 0.01);
	vec2 st=warped*105.0, cell=floor(st);
	float star=(1.0-smoothstep(0.0,0.12,length(fract(st)-vec2(hash(cell+3.0),hash(cell+8.0)))))*step(0.979,hash(cell));
	vec3 col=vec3(0.009,0.013,0.031)+vec3(0.43,0.58,0.92)*star*0.75;
	col+=vec3(0.09,0.04,0.06)*fbm(warped*9.0)*exp(-r*3.5);
	float inc=mix(0.22,0.12,uProgress), dr=length(vec2(q.x,q.y/inc)), da=atan(q.y/inc,q.x);
	float streamAngle = da - uProgress * 0.85;
	float turb = fbm(vec2(cos(streamAngle), sin(streamAngle)) * (4.0 + dr * 28.0)
		+ vec2(dr * 31.0, dr * 12.0));
	float disk=smoothstep(0.143,0.17,dr)*(1.0-smoothstep(0.32,0.56,dr));
	disk*=exp(-max(dr-0.17,0.0)*7.0)*(0.4+0.9*turb)*(0.55+0.45*sin(dr*180.0+8.0*turb));
	vec3 fire=mix(vec3(0.85,0.16,0.035),vec3(1.0,0.72,0.38),smoothstep(0.34,0.77,turb));
	col+=fire*disk*(0.62+0.68*smoothstep(-0.3,0.25,-q.x))*1.9;
	float ring=exp(-abs(r-hole-0.013)*125.0), outer=exp(-abs(r-hole-0.017)*28.0);
	col+=vec3(1.0,0.43,0.13)*outer*0.55;
	col+=vec3(1.0,0.78,0.48)*ring*(0.50+0.50*pow(abs(sin(theta)),0.6))*1.8;
	float lensBow = 0.167 + 0.015 * sin(theta + 0.2);
	float lensedFarSide = exp(-abs(r - lensBow) * 79.0) * smoothstep(0.12, 0.53, q.y / max(r, 0.001));
	float filament = fbm(vec2(cos(theta - uProgress), sin(theta - uProgress)) * (5.0 + r * 55.0));
	col += mix(vec3(0.82, 0.22, 0.056), vec3(1.0, 0.84, 0.68), filament)
		* lensedFarSide * (0.42 + 0.85 * filament);
	float arc=exp(-abs(r-0.17-0.013*sin(theta*2.0))*75.0)*smoothstep(-0.15,0.65,q.y/max(r,0.001));
	col+=vec3(1.0,0.37,0.09)*arc*(0.35+0.65*fbm(vec2(theta*9.0,r*100.0)))*0.75;
	float mask=smoothstep(hole-0.003,hole+0.006,r);
	col*=mask; col+=fire*disk*step(q.y,0.0)*(1.0-mask)*0.9;
	col=(1.0-exp(-col*1.35))*(1.0-0.30*smoothstep(0.2,0.85,length(uv)));
	gl_FragColor=vec4(col,uOpacity);
}`;
