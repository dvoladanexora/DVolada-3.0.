import 'dart:convert';
import 'dart:math';

const orderStatuses = <String>[
  'Pendiente',
  'Aceptado',
  'Preparando',
  'Listo',
  'Recogido',
  'En camino',
  'En ubicación',
  'Entregado',
];
const terminalOrderStatuses = <String>{'Entregado', 'Cancelado', 'Rechazado'};

Map<String, dynamic>? objectMap(Object? value) =>
    value is Map<String, dynamic> ? value : null;
List<Map<String, dynamic>> objectList(Object? value) => value is List
    ? value.whereType<Map<String, dynamic>>().toList(growable: false)
    : const [];
String stringField(
  Map<String, dynamic> value,
  String key, [
  String fallback = '',
]) => value[key] is String ? value[key] as String : fallback;
int? intField(Map<String, dynamic> value, String key) =>
    value[key] is int ? value[key] as int : null;

class OrderPoint {
  const OrderPoint(this.lat, this.lng);
  final double lat;
  final double lng;

  static OrderPoint? parse(Object? raw) {
    final json = objectMap(raw);
    if (json == null) return null;
    final lat = json['latitude'], lng = json['longitude'];
    if (lat is! num ||
        lng is! num ||
        !lat.isFinite ||
        !lng.isFinite ||
        lat.abs() > 90 ||
        lng.abs() > 180) {
      return null;
    }
    return OrderPoint(lat.toDouble(), lng.toDouble());
  }

  double distanceKm(OrderPoint point) {
    const rad = pi / 180;
    final dLat = (point.lat - lat) * rad, dLng = (point.lng - lng) * rad;
    final h =
        pow(sin(dLat / 2), 2) +
        cos(lat * rad) * cos(point.lat * rad) * pow(sin(dLng / 2), 2);
    return 6371 * 2 * asin(sqrt(h.clamp(0, 1)));
  }
}

class CustomerOrder {
  CustomerOrder(this.json);
  final Map<String, dynamic> json;

  String get id => stringField(json, 'id');
  String get number => stringField(json, 'orderNumber');
  String get status => stringField(json, 'status', 'Estado no disponible');
  String get address => stringField(json, 'deliveryAddress');
  bool get terminal => terminalOrderStatuses.contains(status);
  bool get delivered => status == 'Entregado';
  bool get delivery => stringField(json, 'deliveryMethod') == 'delivery';
  bool get hasCourier =>
      delivery &&
      stringField(json, 'courierResponse') == 'accepted' &&
      stringField(json, 'courierId').isNotEmpty;
  bool get mayTrack =>
      hasCourier && {'En camino', 'En ubicación'}.contains(status);
  bool get mayCancel => status == 'Pendiente' && (version ?? 0) > 0;
  int? get version => intField(json, 'version');
  int? get createdAt => intField(json, 'createdAt');
  int? get updatedAt => intField(json, 'updatedAt');
  bool eligibleForRecentReview(DateTime now) =>
      delivered &&
      updatedAt != null &&
      updatedAt! * 1000 >=
          now.millisecondsSinceEpoch - const Duration(days: 1).inMilliseconds;
  int? get total => intField(json, 'totalMinor');
  int? get subtotal => intField(json, 'subtotalMinor');
  int? get deliveryFee => intField(json, 'deliveryFeeMinor');
  int? get discount => intField(json, 'discountMinor');
  int? get legacyCourierRating => intField(json, 'courierRating');
  OrderPoint? get destination => OrderPoint.parse(json['deliveryDestination']);
  List<Map<String, dynamic>> get items => objectList(json['items']);
}

String orderItemLabel(Map<String, dynamic> row) {
  final name = stringField(row, 'name_snapshot', 'Producto');
  final quantity = intField(row, 'quantity');
  final title = quantity == null ? name : '$quantity × $name';
  final raw = row['options_json'];
  if (raw is! String || raw.isEmpty) return title;
  try {
    final options = objectList(jsonDecode(raw))
        .map((option) => stringField(option, 'name'))
        .where((name) => name.trim().isNotEmpty)
        .join(' · ');
    return options.isEmpty ? title : '$title\n$options';
  } on FormatException {
    return title;
  }
}

String moneyHn(int? cents) {
  if (cents == null) return '—';
  final absolute = cents.abs();
  return 'L ${cents < 0 ? '-' : ''}${absolute ~/ 100}.${(absolute % 100).toString().padLeft(2, '0')}';
}

String hondurasTime(int? seconds) {
  if (seconds == null || seconds < 1 || seconds > 5000000000) return '—';
  final local = DateTime.fromMillisecondsSinceEpoch(
    seconds * 1000,
    isUtc: true,
  ).subtract(const Duration(hours: 6));
  String two(int value) => value.toString().padLeft(2, '0');
  return '${two(local.day)}/${two(local.month)}/${local.year} · ${two(local.hour)}:${two(local.minute)}';
}

String orderRequestId() {
  final secure = Random.secure();
  final b = List<int>.generate(16, (_) => secure.nextInt(256));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  final h = b.map((value) => value.toRadixString(16).padLeft(2, '0')).join();
  return '${h.substring(0, 8)}-${h.substring(8, 12)}-${h.substring(12, 16)}-${h.substring(16, 20)}-${h.substring(20)}';
}
