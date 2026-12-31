shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled;
uniform float progress = 0.0;
uniform float ok = 1.0;
void fragment() {
	float u = fract(UV.x + 0.25);
	float dash = step(0.5, fract(UV.x * 14.0 + TIME * 0.35));
	vec3 idle = mix(vec3(0.05), vec3(1.0, 0.86, 0.45), dash);
	vec3 bad = mix(vec3(0.05), vec3(0.75, 0.08, 0.05), dash);
	vec3 col = ok > 0.5 ? idle : bad;
	if (progress > 0.0) col = u < progress ? vec3(0.80, 0.06, 0.04) : vec3(0.03);
	ALBEDO = col;
}
