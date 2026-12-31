shader_type spatial;
render_mode unshaded, shadows_disabled, depth_draw_never;
uniform float strength = 0.1;
varying vec2 w;
void vertex() { w = VERTEX.xz; }
void fragment() {
	vec2 g = abs(fract(w / 2.0 + 0.5 * 0.0) - 0.5);
	float line = smoothstep(0.475, 0.495, max(g.x, g.y));
	ALBEDO = vec3(1.0, 0.95, 0.8);
	ALPHA = max(line, 0.12) * strength;
}
