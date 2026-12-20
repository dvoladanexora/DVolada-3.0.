import 'package:flutter_test/flutter_test.dart';
import 'package:dvolada_cliente/shop/checkout.dart';

void main() {
  test(
    'pickup drops GPS and delivery fees; item extras and discount retained',
    () {
      final line = Line(
        {'id': 'p', 'price_minor': 3000},
        [
          {'id': 'a', 'price_minor': 250},
        ],
        quantity: 2,
      );
      final payload = orderIntent(
        restaurantId: 'r',
        lines: [line],
        delivery: false,
        phone: '99999999',
        deliveryFee: 3500,
        pin: {'latitude': 14.5, 'longitude': -88.5},
        address: 'Casa campo',
        discount: 100,
        coupon: 'QA',
      );
      expect(payload['expectedTotalMinor'], 6400);
      expect(payload['deliveryAddress'], '');
      expect(payload.containsKey('deliveryDestination'), false);
      expect(payload['items'], [
        {
          'productId': 'p',
          'quantity': 2,
          'optionIds': ['a'],
        },
      ]);
    },
  );
  test('delivery accepts saved pin, charges fee, and requires an address if no pin', () {
    final line = Line({'id': 'p', 'price_minor': 3000}, []);
    expect(
      () => orderIntent(
        restaurantId: 'r',
        lines: [line],
        delivery: true,
        phone: '99999999',
        deliveryFee: 3500,
      ),
      throwsA(isA<Exception>()),
    );
    final p = orderIntent(
      restaurantId: 'r',
      lines: [line],
      delivery: true,
      phone: '99999999',
      deliveryFee: 3500,
      pin: {'latitude': 14.0, 'longitude': -88.0},
    );
    expect(p['expectedTotalMinor'], 6500);
    expect(p['deliveryDestination'], {'latitude': 14.0, 'longitude': -88.0});
  });
}
