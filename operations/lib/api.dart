import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

typedef Json = Map<String, dynamic>;
Json jsonObject(Object? value) =>
    value is Map ? Json.from(value) : <String, dynamic>{};
List<Json> jsonRows(Object? value) => value is List
    ? value.whereType<Map>().map((v) => Json.from(v)).toList()
    : <Json>[];
int minor(Object? n) => n is int ? n : 0;
String lempiras(num n) => 'L ${(n / 100).toStringAsFixed(2)}';
String uuid() {
  final r = Random.secure();
  final bytes = List<int>.generate(16, (_) => r.nextInt(256));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  final s = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
  return '${s.substring(0, 8)}-${s.substring(8, 12)}-${s.substring(12, 16)}-${s.substring(16, 20)}-${s.substring(20)}';
}

class ApiException implements Exception {
  final int status;
  final String code;
  const ApiException(this.status, this.code);
  String get friendly => switch (code) {
    'RESTAURANT_NOT_ACCEPTING' => 'El restaurante no está recibiendo pedidos.',
    'PRODUCT_UNAVAILABLE' =>
      'Un producto ya no está disponible. Revisá el menú.',
    'CHECKOUT_TOTAL_CHANGED' =>
      'El total cambió. Revisá los precios antes de confirmar.',
    'COUPON_UNAVAILABLE' => 'El cupón ya no está disponible.',
    'RECENT_SIMILAR_REQUEST' =>
      'Ya existe una solicitud reciente para ese negocio y WhatsApp.',
    'RATE_LIMITED' => 'Esperá unos minutos antes de reintentar.',
    'SIN_CONEXION' => 'No se pudo conectar. Revisá tu conexión.',
    _ =>
      status == 401
          ? 'Revisá tu usuario y contraseña o iniciá sesión nuevamente.'
          : 'No se pudo completar la acción. Revisá los datos e intentá de nuevo.',
  };
}

const role=String.fromEnvironment('ROLE');
const restaurant=role=='restaurant', admin=role=='control';
class ApiClient {
  String restaurantId='', shopName='';
  static const qa = 'https://dvolada-qa.dvoladanexora.workers.dev';
  static const sessionKey = 'dvolada.customer.qa.native.session.v1';
  static const cookieName = restaurant?'__Host-dvolada-restaurant':admin?'__Host-dvolada-control':'__Host-dvolada-client';
  static final _tokenShape = RegExp(r'^[A-Za-z0-9_-]{43}$');
  final HttpClient _http;
  final FlutterSecureStorage vault;
  String? _token;
  String userId = '';
  String displayName = '';
  bool get signedIn => userId.isNotEmpty && _token != null;
  Json profile = {};
  ApiClient({HttpClient? http, FlutterSecureStorage? secureStorage})
    : _http =
          http ??
          (HttpClient()..connectionTimeout = const Duration(seconds: 12)),
      vault = secureStorage ?? const FlutterSecureStorage();

  Uri _uri(String path) {
    if (!path.startsWith('/api/v1/') || path.contains('\\')) {
      throw const ApiException(400, 'INVALID_API_PATH');
    }
    final uri = Uri.parse('$qa$path');
    if (uri.origin != qa ||
        uri.hasFragment ||
        !uri.path.startsWith('/api/v1/')) {
      throw const ApiException(400, 'INVALID_API_PATH');
    }
    return uri;
  }

  String? photoUrl(Object? path) {
    if (path is! String || !path.startsWith('/api/v1/catalog/')) return null;
    try {
      return _uri(path).toString();
    } on ApiException {
      return null;
    }
  }

  Future<Json> pushIdentity() => admin ? post('/api/v1/admin/control/report-push/identity', body: {}) : post('/api/v1/push/identity', body: {'nativeRole': role});

  Future<Json> get(String path, {String? idempotencyKey}) =>
      _send('GET', path, idempotencyKey: idempotencyKey);
  Future<Json> post(String path, {Json? body, String? idempotencyKey}) =>
      _send('POST', path, body: body, idempotencyKey: idempotencyKey);
  Future<Json> patch(String path, {Json? body, String? idempotencyKey}) =>
      _send('PATCH', path, body: body, idempotencyKey: idempotencyKey);
  Future<Json> delete(String path) => _send('DELETE', path);

  Future<Json> _send(
    String method,
    String path, {
    Json? body,
    String? idempotencyKey,
    bool auth = true,
    bool captureSession = false,
  }) async {
    final uri = _uri(path);
    // Never carry a session, password, or order on a redirect.
    try {
      final req = await _http
          .openUrl(method, uri)
          .timeout(const Duration(seconds: 12));
      req.followRedirects = false;
      req.headers.set(HttpHeaders.acceptHeader, 'application/json');
      req.headers.set(HttpHeaders.cacheControlHeader, 'no-store');
      if (method != 'GET') req.headers.set('Origin', qa);
      if (uri.path == '/api/v1/push/identity') {
        req.headers.set(HttpHeaders.userAgentHeader, 'DvoladaFlutter/1.0.11 DvoladaAndroid/1.0.5');
      }
      if(restaurant)req.headers.set('X-Dvolada-Restaurant','1');
      if(admin && auth)req.headers.set('X-Dvolada-Admin','1');
      if(restaurantId.isNotEmpty)req.headers.set('X-Restaurant-ID',restaurantId);
      if (auth && _token != null) {
        req.headers.set(HttpHeaders.cookieHeader, '$cookieName=$_token');
        if (role=='courier' && userId.isNotEmpty) req.headers.set('X-Client-Account', userId);
      }
      if (idempotencyKey != null)
        req.headers.set('Idempotency-Key', idempotencyKey);
      if (body != null) {
        req.headers.contentType = ContentType.json;
        req.add(utf8.encode(jsonEncode(body)));
      }
      final res = await req.close().timeout(const Duration(seconds: 16));
      final status = res.statusCode;
      final buffer = BytesBuilderSafe();
      await for (final chunk in res.timeout(const Duration(seconds: 12))) {
        buffer.add(chunk);
      }
      final text = utf8.decode(buffer.take());
      Json result = {};
      if (text.isNotEmpty &&
          res.headers.contentType?.mimeType == 'application/json') {
        result = jsonObject(jsonDecode(text));
      }
      if (status < 200 || status >= 300)
        throw ApiException(
          status,
          result['error']?.toString() ?? 'ERROR_SERVIDOR',
        );
      if (status != 204 &&
          text.isNotEmpty &&
          res.headers.contentType?.mimeType != 'application/json') {
        throw ApiException(status, 'RESPUESTA_INVALIDA');
      }
      if (captureSession) {
        final cookies = res.cookies.where(
          (c) =>
              c.name == cookieName &&
              c.secure &&
              c.httpOnly &&
              (c.domain == null || c.domain!.isEmpty) &&
              c.path == '/' &&
              _tokenShape.hasMatch(c.value),
        );
        if (cookies.length != 1)
          throw const ApiException(401, 'SESSION_REQUIRED');
        _token = cookies.single.value;
      }
      return result;
    } on SocketException {
      throw const ApiException(0, 'SIN_CONEXION');
    } on TimeoutException {
      throw const ApiException(0, 'SIN_CONEXION');
    } on HttpException {
      throw const ApiException(0, 'SIN_CONEXION');
    } on FormatException {
      throw const ApiException(0, 'RESPUESTA_INVALIDA');
    }
  }

  Future<void> _loadIdentity() async {
    final data=await get('/api/v1/auth/me');
    final info=jsonObject(data['user']);
    final shops=jsonRows(data['restaurants']);
    if (restaurant ? info['sessionAudience']!='restaurant'||shops.length!=1 :
        admin ? info['googleAdmin']!=true||info['role']!='platform_admin' : info['role']!='courier') {
       throw const ApiException(403,'ROLE_FORBIDDEN');
    }
    if(restaurant){restaurantId=shops.single['restaurant_id'] as String;shopName=shops.single['name'].toString();}
    userId = info['id'] as String;
    displayName = info['displayName']?.toString() ?? '';
  }

  Future<bool> restore() async {
    final token = await vault.read(key: sessionKey);
    if (token == null || !_tokenShape.hasMatch(token)) return false;
    _token = token;
    try {
      await _loadIdentity();
      return true;
    } on ApiException catch (e) {
      _token = null;
      if (e.status == 401 || e.status == 403)
        await vault.delete(key: sessionKey);
      else
        rethrow;
      return false;
    }
  }

  Future<String?> password(String mode, Json payload) async {
    if (signedIn || !['login', 'register', 'recover'].contains(mode)) {
      throw const ApiException(400, 'INVALID_AUTH_MODE');
    }
    try {
      final result = await _send(
        'POST',
        admin?'/api/v1/auth/control/native-login':'/api/v1/auth/$role/password/$mode',
        body: payload,
        auth: false,
        captureSession: true,
      );
      await _loadIdentity();
      await vault.write(key: sessionKey, value: _token);
      return result['recovery']?.toString();
    } catch (_) {
      userId = '';
      displayName = '';
      profile = {};
      _token = null;
      rethrow;
    }
  }

  Future<void> signOut() async {
    try {
      if (signedIn) await post('/api/v1/auth/logout', body: {});
    } finally {
      userId = '';
      displayName = '';
      profile = {};
      _token = null;
      await vault.delete(key: sessionKey);
    }
  }
}

// The API is JSON only. Don't allocate unbounded memory on a bad response.
class BytesBuilderSafe {
  final List<int> _bytes = [];
  void add(List<int> chunk) {
    if (_bytes.length + chunk.length > 2 * 1024 * 1024)
      throw const FormatException('Response too large');
    _bytes.addAll(chunk);
  }

  List<int> take() => _bytes;
}
