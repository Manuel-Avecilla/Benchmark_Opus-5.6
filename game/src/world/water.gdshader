shader_type spatial;
render_mode diffuse_lambert, specular_disabled;
varying vec2 w;
void vertex() { w = VERTEX.xz; }
void fragment() {
	float t = TIME * 0.5;
	float a = sin(w.x * 0.55 + t) + sin(w.y * 0.62 - t * 1.2) + sin((w.x + w.y) * 0.38 + t * 0.7);
	float foam = smoothstep(2.15, 2.5, a + 0.35 * sin(w.x * 2.1 + t * 2.0) * sin(w.y * 1.9));
	ALBEDO = mix(vec3(0.07, 0.36, 0.46), vec3(0.62, 0.86, 0.90), foam * 0.7);
	ROUGHNESS = 0.4;
	ALPHA = 0.86;
}
