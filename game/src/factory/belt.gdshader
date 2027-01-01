shader_type spatial;
render_mode diffuse_lambert, specular_disabled;
uniform float speed = 1.35;
varying vec3 p;
void vertex() { p = VERTEX; }
void fragment() {
	float z = p.z + TIME * speed;
	float rib = step(0.86, fract(z * 4.0));
	vec2 q = vec2(abs(p.x), fract(z * 0.5) * 2.0 - 1.0);     // galón de dirección cada 2 m
	float arrow = step(abs(q.y - q.x * 0.9), 0.13) * step(q.x, 0.34);
	vec3 c = mix(vec3(0.075, 0.085, 0.11), vec3(0.045, 0.05, 0.065), rib);
	c = mix(c, vec3(0.90, 0.55, 0.08), arrow * 0.85);
	ALBEDO = OUTPUT_IS_SRGB ? pow(c, vec3(0.4545)) : c;
	ROUGHNESS = 0.95;
}
