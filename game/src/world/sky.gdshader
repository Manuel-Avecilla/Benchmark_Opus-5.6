shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, fog_disabled, world_vertex_coords;
// Cúpula opaca que sigue a la cámara: degradado, resplandor del sol y dos capas de nubes.
// Va como malla y no como Sky para no recalcular la radiancia en cada fotograma.
uniform sampler2D clouds : filter_linear_mipmap, repeat_enable;
uniform vec3 top : source_color = vec3(0.30, 0.60, 0.83);
uniform vec3 horizon : source_color = vec3(0.85, 0.925, 0.925);
uniform vec3 lit : source_color = vec3(1.0, 0.985, 0.95);
uniform vec3 shade : source_color = vec3(0.70, 0.78, 0.87);
uniform vec3 sun_dir = vec3(0.0, 1.0, 0.0);
varying vec3 dir;

void vertex() {
	dir = NORMAL;
	VERTEX = CAMERA_POSITION_WORLD + NORMAL * 405.0;
}

float density(vec2 uv, float t) {
	float m = texture(clouds, uv + t * vec2(0.0016, 0.0006)).r;
	float f = texture(clouds, uv * 3.1 - t * vec2(0.0009, 0.0021)).g;
	return m + (f - 0.5) * 0.07;
}

void fragment() {
	vec3 d = normalize(dir);
	float h = max(d.y, 0.0);
	vec3 col = mix(horizon, top, 1.0 - pow(1.0 - min(h * 1.15, 1.0), 4.5));
	float s = max(dot(d, sun_dir), 0.0);
	col += vec3(1.0, 0.86, 0.62) * (pow(s, 12.0) * 0.10 + pow(s, 220.0) * 0.5);
	if (d.y > 0.015) {
		vec2 uv = d.xz / (d.y + 0.22) * 0.17;
		float n = density(uv, TIME);
		float m = density(uv + sun_dir.xz * 0.022, TIME);     // densidad hacia el sol: da volumen
		float cover = smoothstep(0.50, 0.555, n);
		float light = clamp(0.62 + (n - m) * 3.4 - smoothstep(0.58, 0.90, n) * 0.42, 0.0, 1.0);
		vec3 cl = mix(shade, lit, light) + vec3(1.0, 0.85, 0.6) * pow(s, 8.0) * 0.12;
		cl = mix(horizon, cl, smoothstep(0.0, 0.20, d.y));     // la distancia las funde con la bruma
		col = mix(col, cl, cover * smoothstep(0.015, 0.09, d.y) * 0.95);
	}
	ALBEDO = col;
}
