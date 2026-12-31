shader_type spatial;
// COLOR.a = 1 -> superficie exterior (UV2.x = patrón) · COLOR.a = 0 -> tapa con anillos (UV2.x = nº de anillos)
render_mode diffuse_lambert, specular_disabled;

varying float v_pat;

vec3 to_lin(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void vertex() { v_pat = UV2.x; }

void fragment() {
	vec3 col = to_lin(COLOR.rgb);
	if (COLOR.a < 0.5) {
		float d = length(UV);
		float ring = 0.5 + 0.5 * sin(d * max(v_pat, 2.5) * 6.2832 + sin(atan(UV.y, UV.x) * 3.0) * 0.6);
		col *= mix(1.0, 0.74, ring * 0.55);
		col = mix(col, col * vec3(0.42, 0.34, 0.30), smoothstep(0.88, 0.95, d));
	} else if (v_pat > 0.5 && v_pat < 1.5) {        // corteza con vetas verticales
		float g = h21(vec2(floor(UV.x * 26.0), floor(UV.y * 1.6 + h21(vec2(floor(UV.x * 26.0), 3.0)) * 4.0)));
		col *= 0.86 + 0.24 * g;
	} else if (v_pat > 1.5 && v_pat < 2.5) {        // marcas oscuras de abedul
		vec2 cell = vec2(floor(UV.x * 5.0 + floor(UV.y * 6.0) * 0.37), floor(UV.y * 6.0));
		float m = step(0.70, h21(cell)) * smoothstep(0.32, 0.18, abs(fract(UV.y * 6.0) - 0.5));
		col = mix(col, vec3(0.045, 0.04, 0.045), m * 0.85);
	} else if (v_pat > 2.5 && v_pat < 3.5) {        // fibra de tablón
		col *= 0.90 + 0.14 * h21(vec2(floor(UV.x * 55.0), floor(UV.y * 1.3 + h21(vec2(floor(UV.x * 55.0), 1.0)) * 3.0)));
	} else if (v_pat > 3.5) {                       // viruta
		col *= 0.75 + 0.45 * h21(floor(UV * 16.0));
	}
	ALBEDO = col;
	ROUGHNESS = 0.92;
}
