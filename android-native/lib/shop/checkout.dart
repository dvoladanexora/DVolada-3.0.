import 'dart:convert';

import '../core/api.dart';

class Line {
  final Json product;
  final List<Json> options;
  int quantity;
  Line(this.product, this.options, {this.quantity = 1});
  String get id => product['id'] as String;
  int get cents =>
      minor(product['price_minor']) +
      options.fold(0, (sum, x) => sum + minor(x['price_minor']));
  List<String> get optionIds =>
      options.map((e) => e['id'].toString()).toList()..sort();
  Json asOrder() => {
    'productId': id,
    'quantity': quantity,
    if (options.isNotEmpty) 'optionIds': optionIds,
  };
}

class PendingCheckout {
  final ApiClient api;
  PendingCheckout(this.api);
  String get _storage {
    if (!api.signedIn) throw const ApiException(401, 'SESSION_REQUIRED');
    return 'dvolada.customer.qa.native.pending.v1:${api.userId}';
  }

  Future<Json?> pending() async {
    final raw = await api.vault.read(key: _storage);
    return raw == null ? null : jsonObject(jsonDecode(raw));
  }

  Future<Json> submit(Json intent) async {
    final slot = _storage;
    final prior = await pending();
    if (prior != null) throw const ApiException(409, 'PENDING_ORDER');
    final key = uuid();
    await api.vault.write(
      key: slot,
      value: jsonEncode({'key': key, 'intent': intent}),
    );
    return _save(slot, key, intent);
  }

  Future<Json> recover() async {
    final slot = _storage, p = await pending();
    final key = p?['key'];
    if (key is! String) throw const ApiException(404, 'NO_PENDING_ORDER');
    final result = await api.get(
      '/api/v1/customer/orders/checkout',
      idempotencyKey: key,
    );
    if (result['order'] != null) await api.vault.delete(key: slot);
    return result;
  }

  Future<Json> retry() async {
    final slot = _storage, p = await pending();
    if (p?['key'] is! String || p?['intent'] is! Map)
      throw const ApiException(404, 'NO_PENDING_ORDER');
    return _save(slot, p!['key'] as String, jsonObject(p['intent']));
  }

  Future<Json> _save(String slot, String key, Json intent) async {
    try {
      final result = await api.post(
        '/api/v1/customer/orders',
        body: intent,
        idempotencyKey: key,
      );
      if (result['order'] == null)
        throw const ApiException(0, 'RESPUESTA_INVALIDA');
      await api.vault.delete(key: slot);
      return result;
    } on ApiException catch (e) {
      // Definite validation failures can be corrected; unknown outcomes retain
      // exactly the same key AND payload, even after app restart.
      if (_safeCorrections.contains(e.code)) await api.vault.delete(key: slot);
      rethrow;
    }
  }

  static const _safeCorrections = {
    'RESTAURANT_NOT_ACCEPTING',
    'RESTAURANT_HOURS_CLOSED',
    'PHONE_REQUIRED',
    'PRODUCT_UNAVAILABLE',
    'CHECKOUT_TOTAL_CHANGED',
    'COUPON_UNAVAILABLE',
    'FLASH_UNAVAILABLE',
    'INVALID_DESTINATION_PIN',
    'INVALID_PHONE',
  };
}

Json orderIntent({
  required String restaurantId,
  required List<Line> lines,
  required bool delivery,
  required String phone,
  required int deliveryFee,
  String address = '',
  Json? pin,
  String note = '',
  String? coupon,
  int discount = 0,
  String? flashId,
}) {
  if (lines.isEmpty ||
      lines.any((line) => line.quantity < 1 || line.quantity > 25) ||
      !RegExp(r'^[0-9]{8}$').hasMatch(phone))
    throw const ApiException(400, 'INVALID_PHONE');
  if (delivery && pin == null && address.trim().length < 8) {
    throw const ApiException(400, 'INVALID_DESTINATION_PIN');
  }
  final subtotal = lines.fold<int>(0, (a, b) => a + b.cents * b.quantity),
      fee = delivery ? deliveryFee : 0;
  if (subtotal < 0 || fee < 0 || discount < 0 || discount > subtotal + fee)
    throw const ApiException(400, 'INVALID_ORDER_TOTAL');
  return {
    'restaurantId': restaurantId,
    'deliveryMethod': delivery ? 'delivery' : 'pickup',
    'deliveryAddress': delivery ? address.trim() : '',
    'phone': '+504$phone',
    'expectedTotalMinor': subtotal + fee - discount,
    if (delivery && pin != null) 'deliveryDestination': pin,
    if (note.trim().isNotEmpty) 'note': note.trim(),
    if (coupon != null) 'coupon': coupon,
    if (flashId != null) 'flashId': flashId,
    'items': lines.map((p) => p.asOrder()).toList(),
  };
}
