shader_type spatial;
render_mode diffuse_lambert, specular_disabled;
// Terreno: color por vértice + microrrelieve y tono de una textura repetida a dos escalas,
// y la sombra suave de las nubes (la misma textura y velocidad que sky.gdshader).
uniform sampler2D soil : filter_linear_mipmap, repeat_enable;
uniform sampler2D clouds : filter_linear_mipmap, repeat_enable;
varying vec3 w;
varying vec3 wn;
varying vec3 tint;

void vertex() {
	w = VERTEX;
	wn = NORMAL;
	tint = pow(COLOR.rgb, vec3(2.2));
}

void fragment() {
	vec3 a = texture(soil, w.xz * 0.19).rgb;
	vec3 b = texture(soil, w.zx * 0.043 + 0.37).rgb;
	vec2 g = (a.rg - 0.5) * 0.85 + (b.gr - 0.5) * 0.6;
	NORMAL = normalize((VIEW_MATRIX * vec4(normalize(wn) - vec3(g.x, 0.0, g.y), 0.0)).xyz);
	float tone = 0.72 + 0.30 * a.b + 0.26 * b.b;
	float c = texture(clouds, w.xz * 0.0032 + TIME * vec2(0.0011, 0.0004)).r;
	ALBEDO = tint * tone * (1.0 - 0.20 * smoothstep(0.50, 0.70, c));
	ROUGHNESS = 1.0;
}
