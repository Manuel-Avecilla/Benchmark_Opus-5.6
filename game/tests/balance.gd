extends Node
## Simulación del ritmo económico con los datos reales de DB y del mundo horneado.
## Uso: godot --headless --path game res://tests/balance.tscn
## Hipótesis conservadoras: jugador razonable, sin prisas ni optimización perfecta.

const WALK := 5.0
const LOOK := 7.0            ## s entre árbol y árbol (andar, apuntar)
const HANDLE := 7.0          ## s por pieza: coger, llevar unos metros, soltar en la caja
const HANDLE_AUTO := 3.0      ## s por pieza con el botón de cargar: acercarse y pulsar
const FILL := 0.60           ## huecos entre troncos
const HEAP := 0.30           ## m que la carga asoma por encima del borde
const SPARE := 1.15          ## imprevistos

var bake: WorldBake


func _ready() -> void:
	bake = load("res://assets/world/world.res")
	GeoMap.heights = bake.heights
	var P := func(id: String) -> int: return DB.item(id)["price"]
	var Z := func(id: String) -> int: return DB.zones[id]["price"]
	var stages := [
		# nombre, zona, herramienta, vehículo, proceso, compras que marcan el final de la etapa
		["A pie, hacha vieja", "pinar", "hacha_vieja", "", "", {"Hacha de acero": P.call("hacha_acero")}],
		["A pie, hacha de acero", "pinar", "hacha_acero", "", "", {"Camioneta": P.call("camioneta")}],
		["Camioneta en el pinar", "pinar", "hacha_acero", "camioneta", "", {"Abedular": Z.call("abedular"), "Parcela del Pinar": DB.parcels["p_pinar"]["price"]}],
		["Camioneta en el abedular", "abedular", "hacha_acero", "camioneta", "", {"Hacha forestal": P.call("hacha_forestal"), "Cortadora y 4 cintas": P.call("cortadora") + 4 * P.call("cinta")}],
		["Abedular con cortadora", "abedular", "hacha_forestal", "camioneta", "cortadora", {"Motosierra": P.call("motosierra"), "Robledal": Z.call("robledal"), "Refinadora": P.call("refinadora"), "Almacén": P.call("almacen")}],
		["Robledal, motosierra y refinado", "robledal", "motosierra", "camioneta", "refinadora", {"Camión": P.call("camion"), "Segunda línea": P.call("cortadora") + P.call("refinadora") + 8 * P.call("cinta"), "Planos": P.call("taller") + P.call("decoracion") + P.call("prefab")}],
		["Robledal con camión", "robledal", "motosierra", "camion", "refinadora", {"Motosierra pro": P.call("motosierra_pro"), "Cortadora XL": P.call("cortadora_xl"), "Secuoyas": Z.call("secuoyas")}],
		["Secuoyas con camión", "secuoyas", "motosierra_pro", "camion", "xl", {"Camión grúa": P.call("camion_grua"), "Parcela de las Secuoyas": DB.parcels["p_secuoyas"]["price"]}],
	]
	print("| Etapa | Monedas/min | Objetivo | Coste | Minutos | Acumulado |\n|---|---|---|---|---|---|")
	var total := 0.0
	for s: Array in stages:
		var r := rate(s[1], s[2], s[3], s[4])
		var cost := 0
		for k in s[5]:
			cost += s[5][k]
		var m := cost / r
		total += m
		print("| %s | %d | %s | %d | %.0f | %d h %02d |" % [s[0], roundi(r), ", ".join(PackedStringArray(s[5].keys())), cost, m, int(total) / 60, int(total) % 60])
	print("\n| Convoy | Zona | Monedas/min sin remolque | Con remolque | Precio | Se amortiza en |\n|---|---|---|---|---|---|")
	for c: Array in [["camioneta", "remolque_ligero", "abedular", "hacha_acero", ""], ["camion", "remolque_maderero", "robledal", "motosierra", "refinadora"], ["camion_grua", "remolque_gondola", "secuoyas", "motosierra_pro", "xl"]]:
		var a := rate(c[2], c[3], c[0], c[4])
		var b := rate(c[2], c[3], c[0], c[4], c[1])
		var price: int = DB.trailers[c[1]]["price"]
		print("| %s + %s | %s | %d | %d | %d | %.0f min |" % [DB.vehicles[c[0]]["name"], DB.trailers[c[1]]["name"], DB.zones[c[2]]["name"], roundi(a), roundi(b), price, price / (b - a)])
	print("\n| Transporte | Carga típica (m³) | Prima |\n|---|---|---|")
	for c: Array in [["camioneta"], ["camioneta", "remolque_ligero"], ["camion"], ["camion", "remolque_maderero"], ["camion_grua"], ["camion_grua", "remolque_gondola"]]:
		var vol := 0.0
		for id: String in c:
			vol += box_volume(DB.item(id)) * FILL
		print("| %s | %.1f | +%d %% |" % [" + ".join(c.map(func(id: String) -> String: return DB.item(id)["name"])), vol, roundi(DB.bulk_bonus(vol) * 100)])
	get_tree().quit()


func rate(zone: String, tool: String, veh: String, proc: String, trailer := "") -> float:
	var td: Dictionary = DB.tools[tool]
	var time := 0.0
	var money := 0.0
	var vol := 0.0
	var pieces := 0
	var maxl := 2.6 if veh == "camioneta" else (5.0 if veh != "" else 1.8)
	for t: Array in bake.trees:
		if GeoMap.zone_at(Vector2(t[3], t[4])) != zone:
			continue
		var d: WoodData = (TreeFactory.get_variant(t[0], t[1])["trunk"] as WoodData).scaled(TreeFactory.scale_for(t[0], t[1], t[2]))
		if d.radius_at(0.6) * 2.0 > float(td["cap"]):
			continue
		var parts := d.split(0.55)
		time += LOOK + cut(td, t[0], d.radius_at(0.55) * 2.0)
		var rest := parts[1]
		for b in rest.branches:
			time += cut(td, t[0], b["r0"] * 2.0) + 1.5
		var L := minf(maxl, maxf(1.2, 320.0 / maxf(1.0, PI * d.r0 * d.r0 * DB.species[t[0]]["density"])))
		var n := ceili(rest.length / L)
		for i in range(1, n):
			time += 1.8 + cut(td, t[0], rest.radius_at(rest.length * i / n) * 2.0)
		pieces += n + (rest.branches.size() if veh != "" else 0)
		var k: float = {"": 1.0, "cortadora": 0.80 * DB.kinds["plank"]["mult"], "refinadora": 0.80 * 0.9 * DB.kinds["refined"]["mult"], "xl": 0.85 * 0.9 * DB.kinds["refined"]["mult"]}[proc]
		money += rest.own_volume() * DB.species[t[0]]["price"] * k
		if veh != "":
			money += (rest.volume() - rest.own_volume()) * DB.species[t[0]]["price"] * DB.kinds["branch"]["mult"]
		vol += rest.volume()
	var dist: float = {"pinar": 45.0, "abedular": 230.0, "robledal": 330.0, "secuoyas": 230.0}[zone]
	if veh == "":
		time += pieces * (2.0 * dist / WALK * 1.25 + 3.0)
	else:
		var room := box_volume(DB.vehicles[veh])
		var stop := 25.0
		if trailer != "":
			room += box_volume(DB.trailers[trailer])
			stop += 15.0              # maniobras
		var trips := vol / (room * FILL)
		money *= 1.0 + DB.bulk_bonus(room * FILL)      # se vende cada viaje de una vez
		time += pieces * (HANDLE if veh == "" else HANDLE_AUTO) + trips * (2.0 * dist / 9.0 + stop)
		if proc != "":
			time += pieces * HANDLE * 0.8     # meterlas en la línea y recoger el resultado
	return money / (time * SPARE) * 60.0


func box_volume(d: Dictionary) -> float:
	var b: Array = d["inner"]
	return b[0] * 2.0 * (b[2] - b[1]) * (b[3] - b[4] + HEAP)


func cut(td: Dictionary, sp: String, d: float) -> float:
	var w := DB.cut_work(sp, d)
	return ceilf(w / td["power"]) * float(td["rate"]) if td["type"] == "axe" else w / float(td["power"])
