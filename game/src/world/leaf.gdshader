shader_type spatial;
render_mode diffuse_lambert_wrap, specular_disabled;

global uniform vec3 player_pos;
uniform float fade = 0.0;     // 0 visible · 1 desvanecida

varying vec3 wpos;

// El renderizador de compatibilidad ilumina en sRGB: ahí el color va tal cual.
vec3 to_lin(vec3 c, bool srgb) { return srgb ? c : c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float s = COLOR.a * COLOR.a;
	float t = TIME * 1.1 + wpos.x * 0.35 + wpos.z * 0.27;
	VERTEX += vec3(sin(t), sin(t * 1.7) * 0.25, cos(t * 0.83)) * 0.055 * s;
	VERTEX *= 1.0 + fade * 0.12;
}

void fragment() {
	// hueco punteado cuando la copa tapa al personaje
	vec3 cam = CAMERA_POSITION_WORLD;
	vec3 d = player_pos - cam;
	float k = clamp(dot(wpos - cam, d) / dot(d, d), 0.0, 1.0);
	float dist = distance(wpos, cam + d * k);
	float hole = (1.0 - smoothstep(0.9, 2.1, dist)) * step(k, 0.985) * 0.9;
	float a = max(hole, fade);
	if (a > 0.01) {
		vec2 p = floor(FRAGCOORD.xy);
		float dith = fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
		if (dith < a) discard;
	}
	ALBEDO = to_lin(COLOR.rgb, OUTPUT_IS_SRGB);
	ROUGHNESS = 1.0;
	EMISSION = to_lin(COLOR.rgb, OUTPUT_IS_SRGB) * pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 3.0) * 0.22;     // borde claro
}
