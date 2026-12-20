import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../core/api.dart';

class CustomerProfile {
  const CustomerProfile(this.displayName, this.phone, this.phoneVerified);

  factory CustomerProfile.fromJson(Map<String, dynamic> json) {
    final name = json['displayName'];
    if (name is! String || name.trim().isEmpty) {
      throw const FormatException('Respuesta de perfil no válida.');
    }
    return CustomerProfile(
      name,
      json['phone'] is String ? json['phone'] as String : '',
      json['phoneVerified'] == true,
    );
  }

  final String displayName;
  final String phone;
  final bool phoneVerified;
}

class SavedDestination {
  const SavedDestination({
    required this.id,
    required this.label,
    required this.reference,
    required this.latitude,
    required this.longitude,
  });

  factory SavedDestination.fromJson(Map<String, dynamic> json) {
    final id = json['id'];
    final label = json['label'];
    final latitude = json['latitude'];
    final longitude = json['longitude'];
    if (id is! String ||
        !_uuid.hasMatch(id) ||
        label is! String ||
        label.trim().isEmpty ||
        latitude is! num ||
        longitude is! num ||
        !validPin(latitude.toDouble(), longitude.toDouble())) {
      throw const FormatException('Dirección recibida no válida.');
    }
    return SavedDestination(
      id: id,
      label: label,
      reference: json['reference'] is String ? json['reference'] as String : '',
      latitude: latitude.toDouble(),
      longitude: longitude.toDouble(),
    );
  }

  final String id;
  final String label;
  final String reference;
  final double latitude;
  final double longitude;

  static final _uuid = RegExp(
    r'^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
    caseSensitive: false,
  );

  static bool validPin(double latitude, double longitude) =>
      latitude.isFinite &&
      longitude.isFinite &&
      latitude >= -90 &&
      latitude <= 90 &&
      longitude >= -180 &&
      longitude <= 180;

  Map<String, double> get pin => {'latitude': latitude, 'longitude': longitude};
}

class OrderNoticePreferences {
  const OrderNoticePreferences({
    required this.preparing,
    required this.ready,
    required this.onTheWay,
  });

  factory OrderNoticePreferences.fromJson(Map<String, dynamic> json) {
    if (json['preparing'] is! bool ||
        json['ready'] is! bool ||
        json['onTheWay'] is! bool) {
      throw const FormatException('Preferencias recibidas no válidas.');
    }
    return OrderNoticePreferences(
      preparing: json['preparing'] as bool,
      ready: json['ready'] as bool,
      onTheWay: json['onTheWay'] as bool,
    );
  }

  final bool preparing;
  final bool ready;
  final bool onTheWay;
}

class CustomerReputation {
  const CustomerReputation(this.averageStars, this.ratingCount, this.comments);

  factory CustomerReputation.fromJson(Map<String, dynamic> json) {
    final count = json['ratingCount'];
    final average = json['averageStars'];
    final records = json['comments'];
    if (count is! int || count < 0 || records is! List) {
      throw const FormatException('Resumen de calificaciones no válido.');
    }
    return CustomerReputation(
      average is num && average.isFinite && average >= 1 && average <= 5
          ? average.toDouble()
          : null,
      count,
      records
          .whereType<Map>()
          .map((record) => record['text'])
          .whereType<String>()
          .where((text) => text.trim().isNotEmpty && text.length <= 300)
          .take(20)
          .toList(growable: false),
    );
  }

  final double? averageStars;
  final int ratingCount;
  final List<String> comments;
}

class AccountRepository {
  AccountRepository(this.api, {FlutterSecureStorage? storage})
    : _storage = storage ?? const FlutterSecureStorage(),
      _owner = api.userId;

  final ApiClient api;
  final FlutterSecureStorage _storage;
  final String _owner;

  static const profilePath = '/api/v1/customer/profile';
  static const destinationsPath = '/api/v1/customer/destinations';
  static const noticesPath = '/api/v1/customer/order-notifications';
  static const reputationPath = '/api/v1/customer/profile-reputation';

  void _requireAccount() {
    if (_owner.isEmpty || api.userId != _owner) {
      throw StateError('La sesión de esta cuenta cambió.');
    }
  }

  Future<CustomerProfile> profile() async {
    _requireAccount();
    final json = await api.get(profilePath);
    _requireAccount();
    return CustomerProfile.fromJson(json);
  }

  Future<CustomerProfile> rename(String name) async {
    _requireAccount();
    final clean = name.trim();
    if (clean.length < 2 || clean.length > 80) {
      throw const FormatException('Escribí un nombre de 2 a 80 caracteres.');
    }
    final json = await api.patch(profilePath, body: {'displayName': clean});
    _requireAccount();
    return CustomerProfile.fromJson(json);
  }

  Future<List<SavedDestination>> destinations() async {
    _requireAccount();
    final json = await api.get(destinationsPath);
    _requireAccount();
    final list = json['destinations'];
    if (list is! List || list.length > 12) {
      throw const FormatException('La lista de direcciones no es válida.');
    }
    return list
        .map(
          (value) => SavedDestination.fromJson(
            Map<String, dynamic>.from(value as Map),
          ),
        )
        .toList(growable: false);
  }

  Future<SavedDestination> saveDestination({
    required String label,
    required String reference,
    required double latitude,
    required double longitude,
  }) async {
    _requireAccount();
    final name = label.trim();
    final detail = reference.trim();
    if (name.isEmpty ||
        name.length > 40 ||
        detail.length > 300 ||
        !SavedDestination.validPin(latitude, longitude)) {
      throw const FormatException(
        'Revisá el nombre, la referencia y el punto.',
      );
    }
    final json = await api.post(
      destinationsPath,
      body: {
        'label': name,
        'reference': detail,
        'pin': {'latitude': latitude, 'longitude': longitude},
      },
    );
    _requireAccount();
    final saved = json['destination'];
    if (saved is! Map) {
      throw const FormatException(
        'No se confirmó el guardado de la dirección.',
      );
    }
    return SavedDestination.fromJson(Map<String, dynamic>.from(saved));
  }

  Future<void> removeDestination(SavedDestination destination) async {
    _requireAccount();
    if (!SavedDestination._uuid.hasMatch(destination.id)) {
      throw const FormatException('Dirección no válida.');
    }
    final json = await api.delete('$destinationsPath/${destination.id}');
    _requireAccount();
    if (json['removed'] != true) {
      throw const FormatException('No se confirmó la eliminación.');
    }
  }

  Future<CustomerReputation> reputation() async {
    _requireAccount();
    final json = await api.get(reputationPath);
    _requireAccount();
    return CustomerReputation.fromJson(json);
  }

  Future<OrderNoticePreferences> orderNotices() async {
    _requireAccount();
    final json = await api.get(noticesPath);
    _requireAccount();
    return OrderNoticePreferences.fromJson(json);
  }

  Future<OrderNoticePreferences> setOrderNotice(
    String key,
    bool enabled,
  ) async {
    _requireAccount();
    if (!const {'preparing', 'ready', 'onTheWay'}.contains(key)) {
      throw ArgumentError('No se puede modificar este aviso.');
    }
    final json = await api.patch(noticesPath, body: {key: enabled});
    _requireAccount();
    return OrderNoticePreferences.fromJson(json);
  }

  static const _maxPhotoBytes = 125 * 1024;
  String get _photoKey => 'dvolada.customer.photo.v1.$_owner';

  Future<Uint8List?> photo() async {
    _requireAccount();
    final raw = await _storage.read(key: _photoKey);
    _requireAccount();
    if (raw == null || raw.length > _maxPhotoBytes * 4 ~/ 3 + 4) return null;
    try {
      return base64Decode(raw);
    } on FormatException {
      return null;
    }
  }

  Future<void> savePhoto(Uint8List? bytes) async {
    _requireAccount();
    if (bytes == null) {
      await _storage.delete(key: _photoKey);
    } else {
      if (bytes.length > _maxPhotoBytes) {
        throw const FormatException('La foto no puede superar los 125 KB.');
      }
      await _storage.write(key: _photoKey, value: base64Encode(bytes));
    }
    _requireAccount();
  }
}
