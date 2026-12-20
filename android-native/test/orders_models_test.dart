import 'package:dvolada_cliente/orders/order_models.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('signed DTO limits tracking to accepted courier en route', () {
    final payload = <String, dynamic>{
      'id': 'fixture',
      'orderNumber': 'DV-01',
      'status': 'En camino',
      'courierId': 'courier-fixture',
      'courierResponse': 'accepted',
      'deliveryMethod': 'delivery',
      'totalMinor': 5450,
      'deliveryDestination': {'latitude': 14.4, 'longitude': -89.1},
    };
    final order = CustomerOrder(payload);
    expect(order.mayTrack, isTrue);
    expect(order.hasCourier, isTrue);
    expect(order.destination?.lat, 14.4);
    expect(
      orderItemLabel({
        'name_snapshot': 'Taco',
        'quantity': 2,
        'options_json': '[{"name": "Queso"}]',
      }),
      '2 × Taco\nQueso',
    );
    expect(moneyHn(order.total), 'L 54.50');
    expect(
      CustomerOrder({...payload, 'courierResponse': 'offered'}).mayTrack,
      isFalse,
    );
    expect(
      CustomerOrder({...payload, 'status': 'Entregado'}).mayTrack,
      isFalse,
    );
    expect(CustomerOrder({...payload, 'status': 'Cancelado'}).terminal, isTrue);
    expect(
      CustomerOrder({...payload, 'deliveryMethod': 'pickup'}).mayTrack,
      isFalse,
    );
  });

  test(
    'price, origin-independent Honduras time, and valid web backend UUID',
    () {
      expect(moneyHn(null), '—');
      expect(moneyHn(-1000), 'L -10.00');
      final stamp =
          DateTime.utc(2026, 12, 16, 5, 59).millisecondsSinceEpoch ~/ 1000;
      expect(hondurasTime(stamp), '15/12/2026 · 23:59');
      expect(
        orderRequestId(),
        matches(
          RegExp(
            r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
          ),
        ),
      );
      expect(orderRequestId(), isNot(orderRequestId()));
    },
  );

  test(
    'location rejects nonfinite/out of bounds and uses straight-line distance',
    () {
      expect(
        OrderPoint.parse({'latitude': double.nan, 'longitude': -89}),
        isNull,
      );
      expect(OrderPoint.parse({'latitude': 91, 'longitude': -89}), isNull);
      const a = OrderPoint(0, 0), b = OrderPoint(0, 1);
      expect(a.distanceKm(a), 0);
      expect(a.distanceKm(b), closeTo(111.2, 0.2));
    },
  );
}
