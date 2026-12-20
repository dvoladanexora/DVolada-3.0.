import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import '../lib/core/api.dart';
import '../lib/shop/checkout.dart';
class FakeApi extends ApiClient{
 String? failure;
 String? key;
 @override bool get signedIn=>true;
 @override Future<Json> get(String path,{String? idempotencyKey})async{
  if(failure!=null)throw ApiException(503,failure!);
  return {'user':{'id':'qa-id','role':'customer'}};
 }
 @override Future<Json> post(String path,{Json? body,String? idempotencyKey})async{
  key=idempotencyKey;
  if(failure!=null)throw ApiException(409,failure!);
  return {'order':{'id':'fixture'}};
 }
}
void main(){
 TestWidgetsFlutterBinding.ensureInitialized();
 setUp(()=>FlutterSecureStorage.setMockInitialValues({ApiClient.sessionKey:'0123456789012345678901234567890123456789012'}));
 test('customer restores identity after connection returns',()async{
  final a=FakeApi()..failure='SIN_CONEXION';
  await expectLater(a.restore(),throwsA(isA<ApiException>()));
  a.failure=null;expect(await a.restore(),isTrue);expect(a.userId,'qa-id');
 });
 test('hours rejection releases the checkout for correction',()async{
  final a=FakeApi()..failure='RESTAURANT_HOURS_CLOSED';
  final f=PendingCheckout(a);
  await expectLater(f.submit({'test':1}),throwsA(isA<ApiException>()));
  expect(await f.pending(),isNull);
 });
 test('ambiguous result keeps its original key and request',()async{
  final a=FakeApi()..failure='SIN_CONEXION';
  final f=PendingCheckout(a);
  await expectLater(f.submit({'test':1}),throwsA(isA<ApiException>()));
  final first=a.key;
  expect(first,isNotNull);
  expect((await f.pending())?['intent'],{'test':1});
  a.failure=null;await f.retry();expect(first,a.key);expect(await f.pending(),isNull);
 });
}
