import 'package:dvolada_cliente/core/api.dart';
import 'package:dvolada_cliente/orders/orders_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

class _OrdersFixture extends ApiClient {
  static const orderId = '8bf2cde3-7fdb-4d43-a012-edb959a6a044';
  final calls = <String>[];
  final pending = <String, dynamic>{
    'id': orderId,
    'orderNumber': 'DV-01',
    'deliveryMethod': 'delivery',
    'status': 'Pendiente',
    'version': 1,
    'totalMinor': 5450,
    'createdAt': 1797420000,
  };

  @override
  Future<Json> get(String path, {String? idempotencyKey}) async {
    calls.add('GET $path');
    if (path == '/api/v1/customer/orders')
      return {
        'orders': [pending],
      };
    if (path == '/api/v1/customer/orders/$orderId')
      return {
        'order': {
          ...pending,
          'items': [
            {
              'name_snapshot': 'Almuerzo ficticio',
              'quantity': 1,
              'line_total_minor': 5450,
            },
          ],
        },
      };
    if (path == '/api/v1/customer/orders/$orderId/pin')
      return {'deliveryPin': '004821'};
    throw StateError('Unexpected test path: $path');
  }

  @override
  Future<Json> post(String path, {Json? body, String? idempotencyKey}) async {
    calls.add('POST $path');
    if (path == '/api/v1/customer/orders/$orderId/cancel') {
      expect(body, {'expectedVersion': 1});
      expect(idempotencyKey, isNotNull);
      pending['status'] = 'Cancelado';
      pending['version'] = 2;
      return {
        'order': {'id': orderId, 'status': 'Cancelado', 'version': 2},
      };
    }
    throw StateError('Unexpected test path: $path');
  }
}

void main() {
  testWidgets(
    'history, details, PIN and acknowledged cancellation use their endpoints',
    (tester) async {
      final api = _OrdersFixture();
      await tester.pumpWidget(MaterialApp(home: OrdersPage(api: api)));
      await tester.pumpAndSettle();
      expect(find.text('Pedido DV-01'), findsOneWidget);
      expect(find.text('L 54.50'), findsOneWidget);
      expect(api.calls.where((call) => call.endsWith('/pin')), isEmpty);

      await tester.tap(find.text('Pedido DV-01'));
      await tester.pumpAndSettle();
      expect(find.text('1 × Almuerzo ficticio'), findsOneWidget);
      await tester.tap(find.text('Ver PIN de entrega'));
      await tester.pumpAndSettle();
      expect(find.text('004821'), findsOneWidget);
      await tester.tap(find.text('Cerrar').last);
      await tester.pumpAndSettle();
      expect(find.text('004821'), findsNothing);

      final cancel = find.text('Cancelar pedido');
      await tester.ensureVisible(cancel);
      await tester.tap(cancel);
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(FilledButton, 'Cancelar pedido'));
      await tester.pumpAndSettle();
      expect(find.text('Cancelado'), findsOneWidget);
      expect(api.calls.where((call) => call.contains('/cancel')), hasLength(1));
      await tester.pageBack();
      await tester.pumpAndSettle();
      await tester.tap(find.text('Historial'));
      await tester.pumpAndSettle();
      expect(find.text('Pedido DV-01'), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );
}
