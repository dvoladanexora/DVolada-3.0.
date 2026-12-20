import 'package:dvolada_cliente/account/account_repository.dart';
import 'package:dvolada_cliente/core/api.dart';
import 'package:flutter_test/flutter_test.dart';

class FakeAccountApi extends ApiClient {
  FakeAccountApi() {
    userId = '11111111-1111-4111-8111-111111111111';
  }
  String lastPath = '';
  Json lastBody = {};
  Json result = {};

  @override
  Future<Json> get(String path, {String? idempotencyKey}) async {
    lastPath = path;
    return result;
  }

  @override
  Future<Json> post(String path, {Json? body, String? idempotencyKey}) async {
    lastPath = path;
    lastBody = body ?? {};
    return result;
  }

  @override
  Future<Json> patch(String path, {Json? body, String? idempotencyKey}) async {
    lastPath = path;
    lastBody = body ?? {};
    return result;
  }

  @override
  Future<Json> delete(String path) async {
    lastPath = path;
    return result;
  }
}

void main() {
  final pin = {
    'id': '22222222-2222-4222-8222-222222222222',
    'label': 'Casa',
    'reference': 'Puerta azul',
    'latitude': 14.4,
    'longitude': -89.1,
  };

  test('validates a destination and sends only named pin contract', () async {
    final api = FakeAccountApi()..result = {'destination': pin};
    final repo = AccountRepository(api);
    final home = await repo.saveDestination(
      label: '  Casa  ',
      reference: 'Puerta azul',
      latitude: 14.4,
      longitude: -89.1,
    );
    expect(api.lastPath, AccountRepository.destinationsPath);
    expect(api.lastBody, {
      'label': 'Casa',
      'reference': 'Puerta azul',
      'pin': {'latitude': 14.4, 'longitude': -89.1},
    });
    expect(home.latitude, 14.4);
    expect(
      () => SavedDestination.fromJson({...pin, 'longitude': 200}),
      throwsFormatException,
    );
    api.result = {'removed': true};
    await repo.removeDestination(home);
    expect(api.lastPath, '${AccountRepository.destinationsPath}/${home.id}');
  });

  test('clears access when an account changes', () async {
    final api = FakeAccountApi();
    final repo = AccountRepository(api);
    api.userId = 'another';
    await expectLater(repo.destinations(), throwsStateError);
    expect(api.lastPath, isEmpty);
  });

  test(
    'only allows updates to optional notices, one key per request',
    () async {
      final api = FakeAccountApi()
        ..result = {'preparing': true, 'ready': true, 'onTheWay': false};
      final repo = AccountRepository(api);
      await expectLater(
        repo.setOrderNotice('accepted', false),
        throwsArgumentError,
      );
      expect(api.lastPath, isEmpty);
      expect((await repo.setOrderNotice('preparing', true)).preparing, isTrue);
      expect(api.lastBody, {'preparing': true});
    },
  );

  test(
    'profile edit sends only displayName; phone cannot be overwritten',
    () async {
      final api = FakeAccountApi()
        ..result = {
          'displayName': 'Fixture',
          'phone': '+50400000000',
          'phoneVerified': false,
        };
      final profile = await AccountRepository(api).rename('  Fixture  ');
      expect(api.lastBody, {'displayName': 'Fixture'});
      expect(profile.phone, '+50400000000');
    },
  );
}
