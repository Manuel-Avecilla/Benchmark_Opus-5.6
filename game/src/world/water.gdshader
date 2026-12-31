shader_type spatial;
render_mode diffuse_lambert_wrap, specular_disabled;
varying vec2 w;
void vertex() { w = VERTEX.xz; }
void fragment() {
	float t = TIME * 0.5;
	float a = sin(w.x * 0.55 + t) + sin(w.y * 0.62 - t * 1.2) + sin((w.x + w.y) * 0.38 + t * 0.7);
	float foam = smoothstep(2.15, 2.5, a + 0.35 * sin(w.x * 2.1 + t * 2.0) * sin(w.y * 1.9));
	vec3 c = mix(vec3(0.08, 0.41, 0.52), vec3(0.66, 0.90, 0.94), foam * 0.7);
	ALBEDO = OUTPUT_IS_SRGB ? pow(c, vec3(0.4545)) : c;
	ROUGHNESS = 0.4;
	ALPHA = 0.86;
}
