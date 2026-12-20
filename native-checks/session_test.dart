import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../lib/api.dart';

class FakeApi extends ApiClient {
 int status=200;
 @override Future<Json> post(String path,{Json? body,String? idempotencyKey})async=>throw const ApiException(0,"SIN_CONEXION");
 bool wrong=false;
 String? last;
 @override Future<Json> get(String path,{String? idempotencyKey})async{
  last=path;
  if(status!=200)throw ApiException(status,'SESSION_REQUIRED');
  return {'user':{'id':'qa-id','role':wrong?'customer':admin?'platform_admin':restaurant?'customer':'courier','displayName':'Demo','googleAdmin':admin&&!wrong,'sessionAudience':restaurant&&!wrong?'restaurant':'client'},
  'restaurants':restaurant?[{'restaurant_id':'qa-restaurant','name':'Demo'}]:[]};
 }
}
void main(){
 TestWidgetsFlutterBinding.ensureInitialized();
 const sample='0123456789012345678901234567890123456789012';
 setUp(()=>FlutterSecureStorage.setMockInitialValues({ApiClient.sessionKey:sample}));
 test('restore valid role on restart',()async{
  final api=FakeApi();
  expect(await api.restore(),isTrue);
  expect(api.signedIn,isTrue);
  expect(api.last,'/api/v1/auth/me');
  if(restaurant)expect(api.restaurantId,'qa-restaurant');
  expect(ApiClient.cookieName,restaurant?'__Host-dvolada-restaurant':admin?'__Host-dvolada-control':'__Host-dvolada-client');
 });
 test('keep session after temporary server failure',()async{
  final api=FakeApi()..status=503;
  await expectLater(api.restore(),throwsA(isA<ApiException>()));
  expect(await api.vault.read(key:ApiClient.sessionKey),sample);
  api.status=200;
  expect(await api.restore(),isTrue);
 });
 test('discard expired session',()async{
  final api=FakeApi()..status=401;
  expect(await api.restore(),isFalse);
  expect(await api.vault.read(key:ApiClient.sessionKey),isNull);
 });
 test('reject unexpected role',()async{
  final api=FakeApi()..wrong=true;
  expect(await api.restore(),isFalse);
  expect(api.signedIn,isFalse);
 });
 test('offline logout clears local token',()async{
  final api=FakeApi();
  await api.restore();
  try {await api.signOut();}catch(_){}
  expect(api.signedIn,isFalse);
  expect(await api.vault.read(key:ApiClient.sessionKey),isNull);
 });
}
