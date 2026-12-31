shader_type spatial;
render_mode diffuse_lambert, specular_disabled;
varying vec3 p;
void vertex() { p = VERTEX; }
void fragment() {
	vec2 h = vec2(5.5, 4.5);
	float e = min(h.x - abs(p.x), h.y - abs(p.z));
	float stripe = step(0.5, fract((p.x + p.z) * 0.7));
	vec3 c = mix(vec3(0.30, 0.31, 0.33), vec3(0.36, 0.37, 0.39), step(0.5, fract(p.x * 0.5)));
	c = mix(c, mix(vec3(0.05), vec3(0.86, 0.52, 0.06), stripe), step(e, 0.38));
	ALBEDO = c;
	ROUGHNESS = 0.9;
}
