import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:dvolada_cliente/core/api.dart';
import 'package:dvolada_cliente/core/push.dart';

class FakeApi extends ApiClient {
  int identities=0;
  bool active=true;
  @override bool get signedIn=>active;
  @override Future<Json> pushIdentity() async {identities++;return {'externalId':'fake','jwt':'fake'};}
}
void main(){
  TestWidgetsFlutterBinding.ensureInitialized();
  final messenger=TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
  late FakeApi api;
  late NativePush push;
  late List<String> calls;
  bool seen=false, registered=true;
  setUp((){
    FlutterSecureStorage.setMockInitialValues({});
    api=FakeApi()..userId='test-user';
    push=NativePush(api);
    calls=[];seen=false;registered=true;
    messenger.setMockMethodCallHandler(NativePush.channel,(call)async{
      calls.add(call.method);
      if(call.method=='claimPrompt'){final first=!seen;seen=true;return first;}
      return {'permission':true,'requested':true,'optedIn':registered,'registered':registered};
    });
  });
  tearDown(()=>push.dispose());
  test('first notification banner is claimed once, without a network request',()async{
    expect(await push.claimPrompt(),true);
    expect(await push.claimPrompt(),false);
    api.active=false;
    expect(await push.claimPrompt(),false);
    expect(api.identities,0);
    expect(calls,['claimPrompt','claimPrompt']);
  });
  test('does not request an identity with no saved consent',()async{
    await push.refresh();
    await push.refresh();
    expect(api.identities,0);
    expect(calls,['disable']);
  });
  test('delayed subscription registration does not discard permission or request another identity',()async{
    registered=false;
    await push.enable();
    expect(push.allowed,true);
    expect(push.registered,false);
    expect(await NativePush.vault.read(key:NativePush.ownerKey),'test-user');
    registered=true;
    await push.inspect();
    expect(push.registered,true);
    expect(api.identities,1);
    expect(calls,['enable','status']);
  });
  test('explicit consent followed by resume has no duplicate identity request',()async{
    await push.enable();
    await push.refresh();
    await push.refresh();
    expect(api.identities,1);
    expect(push.allowed,true);
    expect(calls,['enable']);
    await push.disable();
    expect(push.allowed,false);
    expect(calls,['enable','disable']);
  });
}
