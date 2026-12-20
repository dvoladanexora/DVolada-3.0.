import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'api.dart';

class NativePush extends ChangeNotifier {
  NativePush(this.api);
  final ApiClient api;
  static const channel = MethodChannel('hn.nexora.dvolada/push');
  static const vault = FlutterSecureStorage();
  static const ownerKey = 'dvolada.push.owner.v1';
  bool busy = false, disposed = false;
  bool allowed = false, registered = false;
  String? message;
  DateTime? lastRefresh;
  int epoch = 0;
  void update() {if (!disposed) notifyListeners();}
  void readStatus(Map<dynamic,dynamic>? status) {
    allowed = status?['permission'] == true && status?['optedIn'] == true;
    registered = allowed && status?['registered'] == true;
  }
  Future<bool> claimPrompt() async {
    if (!api.signedIn || disposed) return false;
    try {return await channel.invokeMethod<bool>('claimPrompt') == true;}
    catch (_) {return false;}
  }
  Future<void> refresh() async {
    if (disposed || busy || !api.signedIn) return;
    if (lastRefresh != null && DateTime.now().difference(lastRefresh!) < const Duration(minutes:4)) return;
    busy = true; final attempt = epoch; final owner = api.userId;
    lastRefresh = DateTime.now();
    try {
      final saved = await vault.read(key:ownerKey);
      if (attempt != epoch) return;
      if(saved != owner) {
        await channel.invokeMethod('disable');
        if(saved != null) await vault.delete(key:ownerKey);
        allowed=false;registered=false;
        return;
      }
      final identity = await api.pushIdentity();
      if (disposed || attempt != epoch || !api.signedIn || api.userId != owner) return;
      readStatus(await channel.invokeMapMethod('refresh', identity));
    } catch (_) {allowed=false;registered=false;message='No se pudo verificar el servicio de avisos.';}
    finally {if(attempt == epoch){busy=false;update();}}
  }
  Future<void> enable() async {
    if (busy || !api.signedIn || disposed) return;
    busy=true;message=null;update();
    final owner=api.userId, attempt=epoch;
    try {
      final identity=await api.pushIdentity();
      if(disposed || attempt!=epoch || !api.signedIn || api.userId!=owner)return;
      readStatus(await channel.invokeMapMethod('enable',identity));
      if(attempt!=epoch)return;
      if(allowed){await vault.write(key:ownerKey,value:owner);lastRefresh=DateTime.now();}
      else {await vault.delete(key:ownerKey);message='Permiso no concedido. Podés activarlo en ajustes de Android.';}
    } catch (_) {message='No se pudo activar. Intentá desde Notificaciones cuando tengas conexión.';}
    finally {if(attempt==epoch){busy=false;update();}}
  }
  Future<void> disable() async {
    epoch++;busy=true;lastRefresh=null;allowed=false;registered=false;message=null;update();
    try {await channel.invokeMethod('disable');}
    catch (_) {message='No se pudo confirmar la desactivación. Revisá los ajustes de Android.';}
    finally {
      try {await vault.delete(key:ownerKey);} catch (_) {}
      busy=false;update();
    }
  }
  @override void dispose(){disposed=true;epoch++;super.dispose();}
}

Future<void> showPushSettings(BuildContext context, NativePush push) => showDialog<void>(
  context:context,
  builder:(ctx)=>ListenableBuilder(listenable:push,builder:(_,__)=>AlertDialog(
    title:const Text('Notificaciones'),
    content:Column(mainAxisSize:MainAxisSize.min,crossAxisAlignment:CrossAxisAlignment.start,children:[
      Text(push.allowed?(push.registered?'Notificaciones activadas.':'Permiso concedido; registro pendiente.'):'Notificaciones desactivadas.'),
      if(push.message!=null)Padding(padding:const EdgeInsets.only(top:10),child:Text(push.message!)),
      if(push.busy)const Padding(padding:EdgeInsets.only(top:12),child:LinearProgressIndicator()),
    ]),
    actions:[
      TextButton(onPressed:()=>Navigator.pop(ctx),child:const Text('Cerrar')),
      if(push.allowed)TextButton(onPressed:push.busy?null:push.disable,child:const Text('Desactivar')),
      if(!push.allowed || !push.registered)FilledButton(onPressed:push.busy?null:push.enable,child:const Text('Activar')),
    ],
  )),
);
