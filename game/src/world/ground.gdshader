shader_type spatial;
render_mode diffuse_lambert_wrap, specular_disabled;
// Terreno: color liso por vértice y la sombra suave de las nubes (misma textura y velocidad que
// sky.gdshader), que también da manchas de tono muy amplias.
uniform sampler2D clouds : filter_linear_mipmap, repeat_enable;
varying vec3 w;
varying vec3 tint;

void vertex() {
	w = VERTEX;
	tint = OUTPUT_IS_SRGB ? COLOR.rgb : pow(COLOR.rgb, vec3(2.2));     // compatibilidad ilumina en sRGB
}

void fragment() {
	float c = texture(clouds, w.xz * 0.0032 + TIME * vec2(0.0011, 0.0004)).r;
	float t = texture(clouds, w.zx * 0.011 + 0.3).r;
	ALBEDO = tint * (0.93 + 0.16 * smoothstep(0.35, 0.65, t)) * (1.0 - 0.16 * smoothstep(0.50, 0.70, c));
	ROUGHNESS = 1.0;
}
