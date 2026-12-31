shader_type spatial;
// COLOR.a = 1 -> superficie exterior (UV2.x = 2: abedul) · COLOR.a = 0 -> tapa con anillos
render_mode diffuse_lambert_wrap, specular_disabled;

varying float v_pat;

// El renderizador de compatibilidad ilumina en sRGB: ahí el color va tal cual.
vec3 to_lin(vec3 c, bool srgb) { return srgb ? c : c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void vertex() { v_pat = UV2.x; }

void fragment() {
	vec3 col = to_lin(COLOR.rgb, OUTPUT_IS_SRGB);
	if (COLOR.a < 0.5) {                            // tapa: dos anillos gruesos
		float d = length(UV);
		col *= mix(1.0, 0.76, smoothstep(0.03, 0.0, abs(d - 0.62) - 0.05) + smoothstep(0.03, 0.0, abs(d - 0.26) - 0.05));
	} else if (v_pat > 1.5 && v_pat < 2.5) {        // manchas grandes del abedul
		vec2 g = vec2(UV.x * 3.0 + floor(UV.y * 2.2) * 0.37, UV.y * 2.2);
		vec2 c = floor(g);
		vec2 f = (fract(g) - 0.5) * vec2(1.0, 2.6);
		col = mix(col, (OUTPUT_IS_SRGB ? vec3(0.30, 0.27, 0.30) : vec3(0.07, 0.06, 0.07)), step(0.55, h21(c)) * smoothstep(0.42, 0.36, length(f)) * 0.85);
	}
	ALBEDO = col;
	ROUGHNESS = 0.92;
	EMISSION = col * pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 3.0) * 0.2;
}
