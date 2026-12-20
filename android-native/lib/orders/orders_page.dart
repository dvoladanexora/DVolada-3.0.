import 'package:flutter/services.dart';
import 'dart:async';

import 'package:flutter/material.dart';

import '../core/api.dart';
import 'order_models.dart';
import 'order_support.dart';

class OrdersPage extends StatefulWidget {
  const OrdersPage({super.key, required this.api});
  final ApiClient api;

  @override
  State<OrdersPage> createState() => _OrdersPageState();
}

class _OrdersPageState extends State<OrdersPage> {
  List<CustomerOrder>? _orders;
  bool _loading = false, _history = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (_loading) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final response = await widget.api.get('/api/v1/customer/orders');
      if (response['orders'] is! List) throw const FormatException();
      if (mounted)
        setState(
          () =>
              _orders = objectList(response['orders'])
                  .map(CustomerOrder.new)
                  .where((item) => item.id.isNotEmpty)
                  .toList(),
        );
    } catch (error) {
      if (mounted)
        setState(
          () =>
              _error = orderError(error, 'No se pudieron cargar tus pedidos.'),
        );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _details(CustomerOrder order) async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => OrderDetailsPage(api: widget.api, initial: order),
      ),
    );
    if (mounted) await _load();
  }

  @override
  Widget build(BuildContext context) {
    final visible = (_orders ?? const <CustomerOrder>[])
        .where((o) => o.terminal == _history)
        .toList();
    return Scaffold(
      appBar: AppBar(
        title: const Text('Mis pedidos'),
        actions: [
          IconButton(
            onPressed: _loading ? null : _load,
            icon: const Icon(Icons.refresh),
            tooltip: 'Actualizar pedidos',
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
          children: [
            SegmentedButton<bool>(
              segments: const [
                ButtonSegment(
                  value: false,
                  label: Text('En curso'),
                  icon: Icon(Icons.delivery_dining),
                ),
                ButtonSegment(
                  value: true,
                  label: Text('Historial'),
                  icon: Icon(Icons.history),
                ),
              ],
              selected: {_history},
              onSelectionChanged: (value) =>
                  setState(() => _history = value.first),
            ),
            const SizedBox(height: 12),
            if (_loading) const LinearProgressIndicator(),
            if (_error != null) OrderNotice(text: _error!, onRetry: _load),
            if (_orders != null && visible.isEmpty)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(20),
                  child: Text(
                    _history
                        ? 'No hay pedidos finalizados en tu historial reciente.'
                        : 'No tenés pedidos en curso.',
                  ),
                ),
              ),
            for (final order in visible)
              Card(
                margin: const EdgeInsets.symmetric(vertical: 5),
                child: ListTile(
                  leading: Icon(
                    order.delivery
                        ? Icons.delivery_dining
                        : Icons.shopping_bag_outlined,
                  ),
                  title: Text(
                    order.number.isEmpty ? 'Pedido' : 'Pedido ${order.number}',
                  ),
                  subtitle: Text(
                    '${order.status} · ${hondurasTime(order.createdAt)}',
                  ),
                  trailing: Text(
                    moneyHn(order.total),
                    style: Theme.of(context).textTheme.titleSmall,
                  ),
                  onTap: () => _details(order),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class OrderDetailsPage extends StatefulWidget {
  const OrderDetailsPage({super.key, required this.api, required this.initial});
  final ApiClient api;
  final CustomerOrder initial;

  @override
  State<OrderDetailsPage> createState() => _OrderDetailsPageState();
}

class _OrderDetailsPageState extends State<OrderDetailsPage>
    with WidgetsBindingObserver {
  late CustomerOrder _order = widget.initial;
  bool _loading = false,
      _locationLoading = false,
      _active = true,
      _locationUnavailable = false;
  bool _cancelling = false;
  String? _error, _locationError, _cancelKey;
  int? _cancelVersion, _observedAt;
  OrderPoint? _courier;
  Timer? _timer;
  int _ticks = 0;
  final _reviewed = <String>{};

  String get _base =>
      '/api/v1/customer/orders/${Uri.encodeComponent(_order.id)}';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load();
    _timer = Timer.periodic(const Duration(seconds: 12), (_) {
      if (!mounted ||
          !_active ||
          ModalRoute.of(context)?.isCurrent != true ||
          _order.terminal)
        return;
      if (++_ticks % 2 == 0) {
        unawaited(_load(quiet: true));
      } else if (_order.mayTrack && !_locationUnavailable) {
        unawaited(_loadLocation());
      }
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _active = state == AppLifecycleState.resumed;
    if (!_active && mounted)
      setState(() {
        _courier = null;
        _observedAt = null;
      });
    if (_active &&
        mounted &&
        ModalRoute.of(context)?.isCurrent == true &&
        !_order.terminal) {
      unawaited(_load(quiet: true));
    }
  }

  Future<void> _load({bool quiet = false}) async {
    if (_loading) return;
    setState(() {
      _loading = true;
      if (!quiet) _error = null;
    });
    try {
      final response = await widget.api.get(_base);
      final json = objectMap(response['order']);
      if (json == null || json['id'] != _order.id)
        throw const FormatException();
      if (!mounted) return;
      setState(() {
        _order = CustomerOrder({..._order.json, ...json});
        _error = null;
        if (!_order.mayTrack) {
          _courier = null;
          _observedAt = null;
        }
      });
      if (_order.mayTrack && (quiet ? !_locationUnavailable : true))
        await _loadLocation();
    } catch (error) {
      if (mounted)
        setState(
          () => _error = orderError(error, 'No se pudo actualizar el pedido.'),
        );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadLocation() async {
    if (_locationLoading || !_order.mayTrack || !_active) return;
    _locationLoading = true;
    try {
      final response = await widget.api.get('$_base/location');
      if (!mounted || !_order.mayTrack || !_active) return;
      final raw = objectMap(response['location']);
      final timestamp = raw == null ? null : intField(raw, 'updatedAt');
      final now = DateTime.now().millisecondsSinceEpoch ~/ 1000;
      setState(() {
        _locationError = null;
        _locationUnavailable = false;
        _observedAt =
            timestamp != null && timestamp >= now - 90 && timestamp <= now + 10
            ? timestamp
            : null;
        _courier = _observedAt == null ? null : OrderPoint.parse(raw);
      });
    } catch (error) {
      if (!mounted || !_order.mayTrack || !_active) return;
      setState(() {
        _courier = null;
        _observedAt = null;
        _locationUnavailable = error is ApiException && error.status == 404;
        _locationError = _locationUnavailable
            ? null
            : 'No se pudo actualizar la ubicación.';
      });
    } finally {
      _locationLoading = false;
    }
  }

  Future<void> _cancel() async {
    if (!_order.mayCancel || _cancelling) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('¿Cancelar este pedido?'),
        content: const Text(
          'Solo se puede cancelar si el restaurante aún no lo aceptó.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Volver'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Cancelar pedido'),
          ),
        ],
      ),
    );
    if (!mounted || confirmed != true || !_order.mayCancel) return;
    final version = _order.version!;
    if (_cancelVersion != version) {
      _cancelKey = null;
      _cancelVersion = version;
    }
    _cancelKey ??= orderRequestId();
    setState(() {
      _cancelling = true;
      _error = null;
    });
    try {
      final response = await widget.api.post(
        '$_base/cancel',
        body: {'expectedVersion': version},
        idempotencyKey: _cancelKey,
      );
      final changed = objectMap(response['order']);
      if (changed?['id'] != _order.id || changed?['status'] != 'Cancelado')
        throw const FormatException();
      if (!mounted) return;
      setState(() => _order = CustomerOrder({..._order.json, ...changed!}));
      await _load(quiet: true);
    } catch (error) {
      if (mounted)
        setState(
          () => _error = orderError(
            error,
            'No se confirmó la cancelación. Actualizá el pedido o intentá de nuevo.',
          ),
        );
    } finally {
      if (mounted) setState(() => _cancelling = false);
    }
  }

  void _openChat(String channel) => Navigator.of(context).push(
    MaterialPageRoute<void>(
      builder: (_) =>
          OrderChatPage(api: widget.api, id: _order.id, channel: channel),
    ),
  );

  Future<void> _rating(String role) async {
    final saved = await showDialog<bool>(
      context: context,
      builder: (_) =>
          OrderRatingDialog(api: widget.api, id: _order.id, target: role),
    );
    if (mounted && saved == true) setState(() => _reviewed.add(role));
  }

  @override
  void dispose() {
    _timer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text('Pedido ${_order.number}'),
        actions: [
          IconButton(
            onPressed: _loading ? null : _load,
            icon: const Icon(Icons.refresh),
            tooltip: 'Actualizar pedido',
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
          children: [
            if (_loading) const LinearProgressIndicator(),
            if (_error != null) OrderNotice(text: _error!, onRetry: _load),
            _OrderProgress(order: _order),
            if (_order.mayTrack)
              _TrackingCard(
                courier: _courier,
                destination: _order.destination,
                seconds: _observedAt,
                error: _locationError,
                unavailable: _locationUnavailable,
              ),
            if (_order.delivery && !_order.terminal)
              OutlinedButton.icon(
                onPressed: () => showDialog<void>(
                  context: context,
                  builder: (_) =>
                      OrderPinDialog(api: widget.api, path: '$_base/pin'),
                ),
                icon: const Icon(Icons.pin_outlined),
                label: const Text('Ver PIN de entrega'),
              ),
            _OrderSummary(order: _order),
            const SizedBox(height: 10),
            Text(
              'Ayuda con este pedido',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            Wrap(
              spacing: 8,
              runSpacing: 4,
              children: [
                OutlinedButton.icon(
                  onPressed: () => _openChat('restaurant'),
                  icon: const Icon(Icons.storefront),
                  label: const Text('Chat con restaurante'),
                ),
                if (_order.hasCourier)
                  OutlinedButton.icon(
                    onPressed: () => _openChat('courier'),
                    icon: const Icon(Icons.delivery_dining),
                    label: const Text('Chat con repartidor'),
                  ),
                OutlinedButton.icon(
                  onPressed: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) =>
                          OrderClaimPage(api: widget.api, id: _order.id),
                    ),
                  ),
                  icon: const Icon(Icons.flag_outlined),
                  label: const Text('Reportar un problema'),
                ),
              ],
            ),
            if (_order.eligibleForRecentReview(DateTime.now())) ...[
              const SizedBox(height: 12),
              Text(
                'Calificá tu experiencia',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              Wrap(
                spacing: 8,
                children: [
                  OutlinedButton.icon(
                    onPressed: _reviewed.contains('restaurant')
                        ? null
                        : () => _rating('restaurant'),
                    icon: const Icon(Icons.star_outline),
                    label: const Text('Restaurante'),
                  ),
                  if (_order.hasCourier && _order.legacyCourierRating == null)
                    OutlinedButton.icon(
                      onPressed: _reviewed.contains('courier')
                          ? null
                          : () => _rating('courier'),
                      icon: const Icon(Icons.star_outline),
                      label: const Text('Repartidor'),
                    ),
                ],
              ),
            ],
            if (_order.mayCancel)
              TextButton(
                onPressed: _cancelling ? null : _cancel,
                child: const Text('Cancelar pedido'),
              ),
          ],
        ),
      ),
    );
  }
}

class _OrderProgress extends StatelessWidget {
  const _OrderProgress({required this.order});
  final CustomerOrder order;
  @override
  Widget build(BuildContext context) {
    final stages = order.delivery
        ? orderStatuses
        : orderStatuses
              .where(
                (stage) =>
                    !{'Recogido', 'En camino', 'En ubicación'}.contains(stage),
              )
              .toList();
    final step = stages.indexOf(order.status);
    final scheme = Theme.of(context).colorScheme;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              order.status,
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            const SizedBox(height: 4),
            Text(
              order.delivery
                  ? 'Entrega a domicilio'
                  : 'Recoger en el restaurante',
            ),
            if (step >= 0) ...[
              const SizedBox(height: 12),
              LinearProgressIndicator(
                value: (step + 1) / stages.length,
                semanticsLabel: 'Avance del pedido',
              ),
              const SizedBox(height: 9),
              Wrap(
                spacing: 8,
                runSpacing: 2,
                children: [
                  for (final (index, stage) in stages.indexed)
                    Text(
                      stage,
                      style: TextStyle(
                        color: index == step
                            ? scheme.primary
                            : scheme.onSurfaceVariant,
                        fontWeight: index == step
                            ? FontWeight.bold
                            : FontWeight.normal,
                      ),
                    ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _TrackingCard extends StatelessWidget {
  const _TrackingCard({
    required this.courier,
    required this.destination,
    required this.seconds,
    required this.error,
    required this.unavailable,
  });
  final OrderPoint? courier, destination;
  final int? seconds;
  final String? error;
  final bool unavailable;
  @override
  Widget build(BuildContext context) {
    final point = courier, end = destination;
    final distance = point != null && end != null
        ? point.distanceKm(end)
        : null;
    return Card(
      child: Column(
        children: [
          ListTile(
            leading: const Icon(Icons.location_on_outlined),
            title: const Text('Ubicación del repartidor'),
            subtitle: Text(
              unavailable
                  ? 'La ubicación en vivo no está habilitada para este pedido.'
                  : error ??
                        (point == null
                            ? 'Por ahora no hay una ubicación reciente.'
                            : distance == null
                            ? 'Ubicación compartida · ${hondurasTime(seconds)}'
                            : 'A ${distance < 1 ? '${(distance * 1000).round()} m' : '${distance.toStringAsFixed(1)} km'} en línea recta del destino.\nActualizada: ${hondurasTime(seconds)}'),
            ),
            isThreeLine: distance != null,
          ),
          if (point != null)
            Align(
              alignment: Alignment.centerRight,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
                child: TextButton.icon(
                  icon: const Icon(Icons.map_outlined),
                  label: const Text('Copiar coordenadas'),
                  onPressed: () async {
                    final now = DateTime.now().millisecondsSinceEpoch ~/ 1000;
                    final observed = seconds;
                    if (observed == null || now - observed > 90) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text(
                            'La ubicación ya no es reciente. Actualizá el pedido.',
                          ),
                        ),
                      );
                      return;
                    }
                    await Clipboard.setData(ClipboardData(text: '${point.lat},${point.lng}'));
                    if (context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text(
                            'Coordenadas copiadas para abrir en Mapas.',
                          ),
                        ),
                      );
                    }
                  },
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _OrderSummary extends StatelessWidget {
  const _OrderSummary({required this.order});
  final CustomerOrder order;
  @override
  Widget build(BuildContext context) {
    Widget line(String label, String value) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(child: Text(label)),
          const SizedBox(width: 12),
          Text(value),
        ],
      ),
    );
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Detalle del pedido',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            if (order.address.isNotEmpty) const Text('Dirección'),
            if (order.address.isNotEmpty) Text(order.address),
            for (final item in order.items)
              line(
                orderItemLabel(item),
                moneyHn(intField(item, 'line_total_minor')),
              ),
            const Divider(),
            if (order.subtotal != null)
              line('Subtotal', moneyHn(order.subtotal)),
            if (order.deliveryFee != null && order.delivery)
              line('Envío', moneyHn(order.deliveryFee)),
            if ((order.discount ?? 0) > 0)
              line('Descuento', moneyHn(-order.discount!)),
            line('Total', moneyHn(order.total)),
          ],
        ),
      ),
    );
  }
}
