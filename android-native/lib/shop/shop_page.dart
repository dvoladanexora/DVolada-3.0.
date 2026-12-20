import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';

import '../core/api.dart';
import 'checkout.dart';

class ShopState extends ChangeNotifier {
  final List<Line> lines = [];
  Json restaurant = {};
  int get count => lines.fold(0, (a, l) => a + l.quantity);
  int get subtotal => lines.fold(0, (a, l) => a + l.cents * l.quantity);
  Future<void> add(BuildContext context, Json restaurant, Line line) async {
    if (lines.isNotEmpty && this.restaurant['id'] != restaurant['id']) {
      final replace = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: const Text('¿Cambiar de restaurante?'),
          content: const Text(
            'Solo podés pedir de un restaurante por carrito.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: const Text('Conservar carrito'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(c, true),
              child: const Text('Cambiar'),
            ),
          ],
        ),
      );
      if (replace != true) return;
      lines.clear();
    }
    this.restaurant = restaurant;
    final existing = lines.where(
      (x) =>
          x.id == line.id && x.optionIds.join(',') == line.optionIds.join(','),
    );
    if (existing.isNotEmpty) {
      final one = existing.first;
      one.quantity = (one.quantity + line.quantity).clamp(1, 25).toInt();
    } else {
      lines.add(line);
    }
    notifyListeners();
  }

  void change(Line line, int delta) {
    if (line.quantity + delta < 1)
      lines.remove(line);
    else
      line.quantity = (line.quantity + delta).clamp(1, 25).toInt();
    notifyListeners();
  }

  void clear() {
    lines.clear();
    restaurant = {};
    notifyListeners();
  }
}

class RemoteDishPhoto extends StatelessWidget {
  final ApiClient api;
  final Object? path;
  final double size;
  const RemoteDishPhoto({
    super.key,
    required this.api,
    this.path,
    this.size = 68,
  });
  @override
  Widget build(BuildContext context) {
    final uri = api.photoUrl(path);
    final fallback = Container(
      width: size,
      height: size,
      color: Theme.of(context).colorScheme.surfaceContainerHighest,
      child: const Icon(Icons.restaurant_menu),
    );
    return ClipRRect(
      borderRadius: BorderRadius.circular(16),
      child: uri == null
          ? fallback
          : Image.network(
              uri,
              width: size,
              height: size,
              fit: BoxFit.cover,
              errorBuilder: (_, __, ___) => fallback,
            ),
    );
  }
}

class ShopPage extends StatefulWidget {
  final ApiClient api;
  final ShopState cart;
  final bool restaurantsOnly;
  const ShopPage({
    super.key,
    required this.api,
    required this.cart,
    this.restaurantsOnly = false,
  });
  @override
  State<ShopPage> createState() => _ShopPageState();
}

class _ShopPageState extends State<ShopPage> {
  String query = '';
  late Future<Json> current;
  final search = TextEditingController();
  @override
  void initState() {
    super.initState();
    current = fetch();
  }

  @override
  void didUpdateWidget(ShopPage old) {
    super.didUpdateWidget(old);
    if (widget.restaurantsOnly != old.restaurantsOnly) {
      query = '';
      search.clear();
      current = fetch();
    }
  }

  @override
  void dispose() {
    search.dispose();
    super.dispose();
  }

  Future<Json> fetch() async {
    if (!widget.restaurantsOnly)
      return widget.api.get(
        '/api/v1/catalog/feed${query.isEmpty ? '' : '?q=${Uri.encodeQueryComponent(query)}'}',
      );
    final list = <Json>[];
    String cursor = '';
    final cursors = <String>{};
    do {
      final got = await widget.api.get('/api/v1/catalog/restaurants$cursor');
      list.addAll(jsonRows(got['restaurants']));
      final next = jsonObject(got['next']);
      cursor = next['afterName'] is String && next['afterId'] is String
          ? '?${Uri(queryParameters: {'afterName': next['afterName'], 'afterId': next['afterId']}).query}'
          : '';
    } while (cursor.isNotEmpty && cursors.add(cursor));
    return {'restaurants': list};
  }

  void submitSearch(String value) {
    final next = value.trim();
    if(next == query) return;
    setState(() {
      query = next;
      if(!widget.restaurantsOnly) current = fetch();
    });
  }

  Future<void> menu(String id, {String? selectedDish}) async {
    if (id.isEmpty) return;
    await Navigator.push(
      context,
      MaterialPageRoute<void>(
        builder: (_) => MenuPage(
          api: widget.api,
          cart: widget.cart,
          id: id,
          selectedDish: selectedDish,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext c) => FutureBuilder<Json>(
    future: current,
    builder: (c, state) {
      final data = state.data ?? {};
      final rows =
          jsonRows(data[widget.restaurantsOnly ? 'restaurants' : 'products'])
              .where(
                (r) =>
                    !widget.restaurantsOnly ||
                    r['name'].toString().toLowerCase().contains(
                      query.toLowerCase(),
                    ),
              )
              .toList();
      return RefreshIndicator(
        onRefresh: () async {
          setState(() => current = fetch());
          try {
            await current;
          } catch (_) {}
        },
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(18),
          children: [
            if (!widget.restaurantsOnly)
              Card(
                color: Theme.of(c).colorScheme.primaryContainer,
                child: Padding(
                  padding: const EdgeInsets.all(22),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Pedí fácil, que te llega de volada.',
                        style: TextStyle(
                          fontSize: 26,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      const SizedBox(height: 6),
                      const Text(
                        'Elegí tu comida, para recoger o a domicilio.',
                      ),
                    ],
                  ),
                ),
              ),
            const SizedBox(height: 12),
            TextField(
              controller: search,
              maxLength: 60,
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                labelText: widget.restaurantsOnly
                    ? 'Buscar restaurante'
                    : '¿Qué deseás comer?',
                prefixIcon: const Icon(Icons.search),
                counterText: '',
                suffixIcon: IconButton(
                  icon: const Icon(Icons.arrow_forward),
                  tooltip: 'Buscar',
                  onPressed: () => submitSearch(search.text),
                ),
              ),
              onSubmitted: submitSearch,
            ),
            const SizedBox(height: 14),
            if (state.connectionState != ConnectionState.done)
              const Center(child: CircularProgressIndicator())
            else if (state.hasError) ...[
              const Text('No se pudo cargar el catálogo.'),
              TextButton(
                onPressed: () => setState(() => current = fetch()),
                child: const Text('Reintentar'),
              ),
            ] else if (rows.isEmpty)
              const Text('No se encontraron resultados.')
            else
              LayoutBuilder(builder: (context, constraints) {
                final columns = constraints.maxWidth >= 900 ? 3 : constraints.maxWidth >= 560 ? 2 : 1;
                final width = (constraints.maxWidth - (columns - 1) * 12) / columns;
                return Wrap(spacing: 12, runSpacing: 4, children: [
                  for (final row in rows)
                    SizedBox(width: width, child: Card(
                  child: ListTile(
                    leading: RemoteDishPhoto(
                      api: widget.api,
                      path: row['photoUrl'],
                      size: 52,
                    ),
                    title: Text(row['name'].toString()),
                    subtitle: Text(
                      widget.restaurantsOnly
                          ? (row['online_state'] == 'open'
                                ? 'Disponible'
                                : 'En pausa')
                          : '${row['restaurant_name']} · ${lempiras(minor(row['price_minor']))}',
                    ),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => menu(
                      (widget.restaurantsOnly
                                  ? row['id']
                                  : row['restaurant_id'])
                              ?.toString() ??
                          '',
                      selectedDish: widget.restaurantsOnly
                          ? null
                          : row['id']?.toString(),
                    ),
                  ),
                )),
                ]);
              }),
            if (!widget.restaurantsOnly && data['next'] is String)
              OutlinedButton(
                onPressed: () {
                  final prior = jsonRows(data['products']);
                  setState(
                    () => current = widget.api
                        .get(
                          '/api/v1/catalog/feed?${Uri(queryParameters: {if (query.isNotEmpty) 'q': query, 'after': data['next']}).query}',
                        )
                        .then(
                          (next) => {
                            ...next,
                            'products': [
                              ...prior,
                              ...jsonRows(next['products']),
                            ],
                          },
                        ),
                  );
                },
                child: const Text('Ver más platos'),
              ),
          ],
        ),
      );
    },
  );
}

class MenuPage extends StatefulWidget {
  final ApiClient api;
  final ShopState cart;
  final String id;
  final String? selectedDish;
  const MenuPage({
    super.key,
    required this.api,
    required this.cart,
    required this.id,
    this.selectedDish,
  });
  @override
  State<MenuPage> createState() => _MenuPageState();
}

class _MenuPageState extends State<MenuPage> {
  late Future<Json> load;
  @override
  void initState() {
    super.initState();
    load = menu();
  }

  Future<Json> menu() => widget.api.get(
    '/api/v1/catalog/restaurants/${Uri.encodeComponent(widget.id)}/products',
  );
  Future<void> select(Json rest, Json food) async {
    final line = await showModalBottomSheet<Line>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => _DishEditor(api: widget.api, food: food),
    );
    if (line != null && mounted) {
      await widget.cart.add(context, rest, line);
      if (mounted && widget.cart.lines.contains(line))
        ScaffoldMessenger.of(context)
            .showSnackBar(const SnackBar(content: Text('Agregado al carrito')));
    }
  }

  @override
  Widget build(BuildContext c) => Scaffold(
    appBar: AppBar(title: const Text('Menú del restaurante')),
    body: FutureBuilder<Json>(
      future: load,
      builder: (context, state) {
        if (state.connectionState != ConnectionState.done)
          return const Center(child: CircularProgressIndicator());
        if (state.hasError)
          return Center(
            child: TextButton(
              onPressed: () => setState(() => load = menu()),
              child: const Text('No se pudo abrir el menú. Reintentar.'),
            ),
          );
        final rest = jsonObject(state.data?['restaurant']),
            foods = jsonRows(state.data?['products']);
        final open = rest['online_state'] == 'open';
        foods.sort(
          (a, b) => a['id'] == widget.selectedDish
              ? -1
              : b['id'] == widget.selectedDish
              ? 1
              : 0,
        );
        return ListView(
          padding: const EdgeInsets.all(18),
          children: [
            if (rest['coverUrl'] != null &&
                widget.api.photoUrl(rest['coverUrl']) != null)
              ClipRRect(
                borderRadius: BorderRadius.circular(24),
                child: Image.network(
                  widget.api.photoUrl(rest['coverUrl'])!,
                  height: 160,
                  fit: BoxFit.cover,
                  errorBuilder: (_, __, ___) => const SizedBox(),
                ),
              ),
            Row(
              children: [
                RemoteDishPhoto(api: widget.api, path: rest['logoUrl']),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    rest['name']?.toString() ?? 'Restaurante',
                    style: Theme.of(c).textTheme.headlineSmall,
                  ),
                ),
              ],
            ),
            if (rest['address']?.toString().isNotEmpty == true)
              Text(rest['address'].toString()),
            if (rest['description']?.toString().isNotEmpty == true)
              Text(rest['description'].toString()),
            if (!open) const Text('No está recibiendo pedidos por ahora.'),
            const SizedBox(height: 12),
            if (foods.isEmpty) const Text('Aún no hay platos disponibles.'),
            for (final food in foods)
              Card(
                child: ListTile(
                  leading: RemoteDishPhoto(
                    api: widget.api,
                    path: food['photoUrl'],
                    size: 52,
                  ),
                  title: Text(food['name'].toString()),
                  subtitle: Text(
                    '${food['description'] ?? ''}\n${lempiras(minor(food['price_minor']))}'
                        .trim(),
                  ),
                  trailing: const Icon(Icons.add_circle_outline),
                  enabled: open,
                  onTap: () => select(rest, food),
                ),
              ),
          ],
        );
      },
    ),
  );
}

class _DishEditor extends StatefulWidget {
  final ApiClient api;
  final Json food;
  const _DishEditor({required this.api, required this.food});
  @override
  State<_DishEditor> createState() => _DishEditorState();
}

class _DishEditorState extends State<_DishEditor> {
  final choices = <Json>[];
  int qty = 1;
  @override
  Widget build(BuildContext context) {
    final food = widget.food;
    final extras = jsonRows(food['options']);
    final total =
        minor(food['price_minor']) +
        choices.fold<int>(0, (s, x) => s + minor(x['price_minor']));
    return SafeArea(
      child: FractionallySizedBox(
        heightFactor: .82,
        child: ListView(
          padding: const EdgeInsets.all(22),
          children: [
            RemoteDishPhoto(api: widget.api, path: food['photoUrl'], size: 140),
            const SizedBox(height: 12),
            Text(
              food['name'].toString(),
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            if (food['description'] != null)
              Text(food['description'].toString()),
            for (final o in extras)
              CheckboxListTile(
                value: choices.contains(o),
                title: Text(
                  '${o['name']} · ${lempiras(minor(o['price_minor']))}',
                ),
                onChanged: (v) => setState(() {
                  if (v != true) {
                    choices.remove(o);
                    return;
                  }
                  if (o['kind'] == 'variant')
                    choices.removeWhere((x) => x['kind'] == 'variant');
                  if (choices.length < 8) choices.add(o);
                }),
              ),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                IconButton(
                  onPressed: qty > 1 ? () => setState(() => qty--) : null,
                  icon: const Icon(Icons.remove),
                ),
                Text('$qty'),
                IconButton(
                  onPressed: qty < 25 ? () => setState(() => qty++) : null,
                  icon: const Icon(Icons.add),
                ),
              ],
            ),
            FilledButton(
              onPressed: () => Navigator.pop(
                context,
                Line(food, [...choices], quantity: qty),
              ),
              child: Text('Agregar · ${lempiras(total * qty)}'),
            ),
          ],
        ),
      ),
    );
  }
}

class CartScreen extends StatefulWidget {
  final ApiClient api;
  final ShopState cart;
  final Future<bool> Function() login;
  final VoidCallback showOrders;
  const CartScreen({
    super.key,
    required this.api,
    required this.cart,
    required this.login,
    required this.showOrders,
  });
  @override
  State<CartScreen> createState() => _CartScreenState();
}

class _CartScreenState extends State<CartScreen> {
  bool review = false, delivery = false, busy = false, pending = false;
  String error = '';
  String? coupon;
  int discount = 0;
  Json? pin;
  List<Json> destinations = [];
  final phone = TextEditingController(),
      address = TextEditingController(),
      notes = TextEditingController(),
      couponInput = TextEditingController();
  PendingCheckout get flow => PendingCheckout(widget.api);
  @override
  void initState() {
    super.initState();
    refreshPending();
  }

  Future<void> refreshPending() async {
    if (!widget.api.signedIn) return;
    try {
      final active = await flow.pending() != null;
      if (mounted) setState(() => pending = active);
    } catch (_) {}
  }

  @override
  void dispose() {
    for (final c in [phone, address, notes, couponInput]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> start() async {
    if (!widget.api.signedIn && !(await widget.login())) return;
    if (!mounted) return;
    setState(() => review = true);
    await refreshPending();
    try {
      final res = await Future.wait([
        widget.api.get('/api/v1/customer/profile'),
        widget.api.get('/api/v1/customer/destinations'),
      ]);
      if (!mounted) return;
      final digits =
          (res[0]['phone'] ?? jsonObject(res[0]['profile'])['phone'] ?? '')
              .toString()
              .replaceAll(RegExp(r'\D'), '');
      if (phone.text.isEmpty && digits.length >= 8)
        phone.text = digits.substring(digits.length - 8);
      setState(() => destinations = jsonRows(res[1]['destinations']));
    } catch (_) {}
  }

  Future<void> currentPin() async {
    try {
      var p = await Geolocator.checkPermission();
      if (p == LocationPermission.denied)
        p = await Geolocator.requestPermission();
      if (p == LocationPermission.denied ||
          p == LocationPermission.deniedForever)
        throw const FormatException('permission');
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 12),
        ),
      );
      if (mounted)
        setState(() {
          pin = {'latitude': pos.latitude, 'longitude': pos.longitude};
          error = '';
        });
    } catch (_) {
      if (mounted)
        setState(
          () => error = 'No se pudo obtener tu ubicación. Podés elegir una dirección guardada o escribirla.',
        );
    }
  }

  Future<void> applyCoupon() async {
    final code = couponInput.text.trim();
    if (code.isEmpty || busy || pending) return;
    setState(() {
      busy = true;
      error = '';
    });
    try {
      final r = await widget.api.post(
        '/api/v1/customer/coupon',
        body: {'restaurantId': widget.cart.restaurant['id'], 'coupon': code},
      );
      final p = r;
      final value = minor(p['discountMinor'] ?? p['discount_minor']);
      if (value <= 0) throw const ApiException(422, 'COUPON_UNAVAILABLE');
      if (mounted)
        setState(() {
          coupon = (p['code'] ?? code).toString();
          discount = value.clamp(0, widget.cart.subtotal).toInt();
        });
    } on ApiException catch (e) {
      if (mounted) setState(() => error = e.friendly);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> submit({bool retry = false, bool verify = false}) async {
    if (busy) return;
    setState(() {
      busy = true;
      error = '';
    });
    try {
      final cart = widget.cart;
      final result = verify
          ? await flow.recover()
          : retry
          ? await flow.retry()
          : await flow.submit(
              orderIntent(
                restaurantId: cart.restaurant['id'].toString(),
                lines: cart.lines,
                delivery: delivery,
                phone: phone.text,
                deliveryFee: minor(cart.restaurant['delivery_fee_minor']),
                address: address.text,
                pin: pin,
                note: notes.text,
                coupon: coupon,
                discount: discount,
              ),
            );
      if (!mounted) return;
      if (result['order'] == null) {
        setState(
          () => error =
              'Todavía no hay confirmación. Podés reintentar el mismo envío.',
        );
        return;
      }
      widget.cart.clear();
      setState(() {
        pending = false;
        review = false;
        coupon = null;
        discount = 0;
      });
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Pedido confirmado.')));
      widget.showOrders();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(
        () => error = e.code == 'INVALID_PHONE'
            ? 'Ingresá un teléfono de Honduras de ocho dígitos.'
            : e.code == 'INVALID_DESTINATION_PIN'
            ? 'Ingresá una dirección o elegí un pin.'
            : e.friendly,
      );
    } catch (_) {
      if (mounted)
        setState(
          () => error =
              'No se pudo confirmar. Consultá Pedidos antes de volver a pagar.',
        );
    } finally {
      if (mounted) setState(() => busy = false);
      await refreshPending();
    }
  }

  @override
  Widget build(BuildContext c) => ListenableBuilder(
    listenable: widget.cart,
    builder: (c, _) {
      final cart = widget.cart;
      void change(Line l, int d) {
        cart.change(l, d);
        setState(() {
          discount = 0;
          coupon = null;
        });
      }

      return ListView(
        padding: const EdgeInsets.all(18),
        children: [
          Text(
            review ? 'Confirmar pedido' : 'Tu carrito',
            style: Theme.of(c).textTheme.headlineMedium,
          ),
          if (error.isNotEmpty) Text(error),
          if (pending) ...[
            const Text(
              'Hay un pedido pendiente de confirmación. No hagás otro para evitar duplicarlo.',
            ),
            FilledButton(
              onPressed: busy ? null : () => submit(verify: true),
              child: const Text('Buscar confirmación'),
            ),
            OutlinedButton(
              onPressed: busy ? null : () => submit(retry: true),
              child: const Text('Reintentar el mismo envío'),
            ),
          ] else if (cart.lines.isEmpty)
            const Text('Agregá un plato desde el menú.'),
          if (!pending && cart.lines.isNotEmpty) ...[
            Text(
              cart.restaurant['name'].toString(),
              style: Theme.of(c).textTheme.titleLarge,
            ),
            for (final line in cart.lines)
              Card(
                child: ListTile(
                  title: Text(line.product['name'].toString()),
                  subtitle: Text('${lempiras(line.cents)} c/u'),
                  trailing: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      IconButton(
                        icon: const Icon(Icons.remove),
                        tooltip: 'Quitar uno',
                        onPressed: busy ? null : () => change(line, -1),
                      ),
                      Text('${line.quantity}'),
                      IconButton(
                        icon: const Icon(Icons.add),
                        tooltip: 'Agregar uno',
                        onPressed: busy ? null : () => change(line, 1),
                      ),
                    ],
                  ),
                ),
              ),
            if (!review)
              FilledButton(
                onPressed: busy ? null : start,
                child: Text('Continuar · ${lempiras(cart.subtotal)}'),
              ),
            if (review) ...[
              SegmentedButton<bool>(
                segments: const [
                  ButtonSegment(
                    value: false,
                    label: Text('Recoger'),
                    icon: Icon(Icons.store),
                  ),
                  ButtonSegment(
                    value: true,
                    label: Text('A domicilio'),
                    icon: Icon(Icons.delivery_dining),
                  ),
                ],
                selected: {delivery},
                onSelectionChanged: busy
                    ? null
                    : (v) => setState(() => delivery = v.single),
              ),
              const SizedBox(height: 16),
              TextField(
                controller: phone,
                enabled: !busy,
                keyboardType: TextInputType.phone,
                inputFormatters: [
                  FilteringTextInputFormatter.digitsOnly,
                  LengthLimitingTextInputFormatter(8),
                ],
                decoration: const InputDecoration(
                  labelText: 'Teléfono',
                  prefixText: '+504 ',
                ),
              ),
              if (delivery) ...[
                if (destinations.isNotEmpty)
                  DropdownButtonFormField<String>(
                    decoration: const InputDecoration(
                      labelText: 'Direcciones guardadas',
                    ),
                    items: destinations
                        .map(
                          (d) => DropdownMenuItem(
                            value: d['id'].toString(),
                            child: Text(d['label'].toString()),
                          ),
                        )
                        .toList(),
                    onChanged: busy
                        ? null
                        : (value) {
                            final d = destinations.firstWhere(
                              (d) => d['id'] == value,
                            );
                            setState(() {
                              address.text = d['reference']?.toString() ?? '';
                              pin = {
                                'latitude': d['latitude'],
                                'longitude': d['longitude'],
                              };
                            });
                          },
                  ),
                OutlinedButton.icon(
                  onPressed: busy ? null : currentPin,
                  icon: const Icon(Icons.my_location),
                  label: const Text('Usar mi ubicación'),
                ),
                if (pin != null)
                  TextButton(
                    onPressed: busy ? null : () => setState(() => pin = null),
                    child: const Text('Ubicación seleccionada · Quitar'),
                  ),
                TextField(
                  controller: address,
                  enabled: !busy,
                  onChanged: (_) {
                    if (pin != null) setState(() => pin = null);
                  },
                  maxLength: 300,
                  decoration: InputDecoration(
                    labelText: pin != null
                        ? 'Referencia (opcional)'
                        : 'Dirección y referencia',
                  ),
                ),
              ],
              TextField(
                controller: notes,
                enabled: !busy,
                maxLength: 300,
                maxLines: 2,
                decoration: const InputDecoration(
                  labelText: 'Indicaciones para el restaurante',
                ),
              ),
              TextField(
                controller: couponInput,
                enabled: !busy,
                maxLength: 24,
                decoration: InputDecoration(
                  labelText: 'Cupón',
                  suffixIcon: TextButton(
                    onPressed: busy ? null : applyCoupon,
                    child: const Text('Aplicar'),
                  ),
                ),
              ),
              const Divider(),
              Text('Productos: ${lempiras(cart.subtotal)}'),
              if (delivery)
                Text(
                  'Envío: ${lempiras(minor(cart.restaurant['delivery_fee_minor']))}',
                ),
              if (discount > 0) Text('Descuento: ${lempiras(discount)}'),
              Text(
                'Total estimado: ${lempiras(cart.subtotal + (delivery ? minor(cart.restaurant['delivery_fee_minor']) : 0) - discount)}',
                style: Theme.of(c).textTheme.titleLarge,
              ),
              const Text(
                'El servidor verifica el total y que el restaurante pueda recibir el pedido.',
              ),
              FilledButton(
                onPressed: busy ? null : () => submit(),
                child: Text(busy ? 'Confirmando…' : 'Confirmar pedido'),
              ),
            ],
          ],
        ],
      );
    },
  );
}
