shader_type spatial;
render_mode diffuse_lambert, specular_disabled;
uniform float speed = 1.35;
uniform float turn = 0.0;          // -1 y 1: arco de 3 m de radio hacia ese lado
varying vec3 p;
void vertex() { p = VERTEX; }
void fragment() {
	vec2 at = vec2(p.x, p.z);
	if (turn != 0.0) {
		vec2 c = vec2(2.0 - p.x * turn, 2.0 - p.z);              // desde el centro del giro
		at = vec2(length(c) - 3.0, 2.0 - atan(c.y, c.x) * 3.0);
	}
	float z = at.y + TIME * speed;
	float rib = step(0.86, fract(z * 4.0));
	vec2 q = vec2(abs(at.x), fract(z * 0.5) * 2.0 - 1.0);     // galón de dirección cada 2 m
	float arrow = step(abs(q.y - q.x * 0.9), 0.16) * step(q.x, 0.44);
	vec3 c = mix(vec3(0.075, 0.085, 0.11), vec3(0.045, 0.05, 0.065), rib);
	c = mix(c, vec3(0.90, 0.55, 0.08), arrow * 0.9);
	ALBEDO = OUTPUT_IS_SRGB ? pow(c, vec3(0.4545)) : c;
	ROUGHNESS = 0.95;
}
