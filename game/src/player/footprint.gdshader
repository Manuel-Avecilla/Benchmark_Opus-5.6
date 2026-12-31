shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never;
// Contorno de esquinas redondas: dónde caerá la pieza, o qué objeto está seleccionado.
uniform vec2 half_size = vec2(1.0);
uniform vec4 color : source_color = vec4(1.0, 0.85, 0.4, 0.8);
varying vec2 q;
void vertex() { q = VERTEX.xz * 2.0 * (half_size + 0.15); }
void fragment() {
	float r = min(min(half_size.x, half_size.y), 0.45);
	vec2 e = abs(q) - half_size + r;
	float d = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - r;
	float line = 1.0 - smoothstep(0.035, 0.06, abs(d));
	ALBEDO = color.rgb;
	ALPHA = color.a * max(line, 0.20 * step(d, 0.0));
}
