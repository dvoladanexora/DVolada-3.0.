import 'dart:async';
import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'api.dart';

/// Only sends position for an accepted, ongoing delivery after explicit consent.
/// No background service, no permission prompts on launch, no overlapping writes.
class CourierLocationPanel extends StatefulWidget {
  const CourierLocationPanel({super.key,required this.api,required this.orderId});
  final ApiClient api;
  final String orderId;
  @override State<CourierLocationPanel> createState()=>_CourierLocationPanelState();
}
class _CourierLocationPanelState extends State<CourierLocationPanel> with WidgetsBindingObserver {
  bool enabled=false,foreground=true,stopping=false,shared=false,permissionReady=false;
  Timer? timer; Future<void>? flight; DateTime? lastAttempt;
  String message='Compartí la ubicación durante esta entrega.';
  String get path=>'/api/v1/courier/orders/${widget.orderId}/location';
  @override void initState(){super.initState();WidgetsBinding.instance.addObserver(this);}
  @override void didChangeAppLifecycleState(AppLifecycleState state){
    foreground=state==AppLifecycleState.resumed;
    if(!foreground&&enabled&&lastAttempt!=null)unawaited(stop());
    if(foreground&&enabled&&permissionReady&&lastAttempt==null)tick();
  }
  Future<void> start()async{
    if(enabled||stopping||!foreground)return;
    setState((){enabled=true;message='Verificando permiso de ubicación…';});
    try{
      if(!await Geolocator.isLocationServiceEnabled()){if(mounted)setState((){enabled=false;message='Activá la ubicación del teléfono.';});return;}
      var permission=await Geolocator.checkPermission();
      if(permission==LocationPermission.denied)permission=await Geolocator.requestPermission();
      if(!mounted||!enabled)return;
      if(permission==LocationPermission.denied||permission==LocationPermission.deniedForever){
        setState((){enabled=false;message='Permiso no concedido. Revisá los ajustes del teléfono.';});return;
      }
      permissionReady=true;
      if(foreground)tick();
    }catch(_){if(mounted)setState((){enabled=false;message='No se pudo iniciar la ubicación.';});}
  }
  void tick(){
    timer?.cancel();
    if(!mounted||!enabled||!foreground||!permissionReady||flight!=null)return;
    final previous=lastAttempt;
    if(previous!=null&&DateTime.now().difference(previous)<const Duration(seconds:20)){
      timer=Timer(const Duration(seconds:20),tick);return;
    }
    lastAttempt=DateTime.now();
    final task=send();flight=task;
    unawaited(task.whenComplete((){
      flight=null;
      if(mounted&&enabled&&foreground)timer=Timer(const Duration(seconds:20),tick);
    }));
  }
  Future<void> send()async{
    try{
      final p=await Geolocator.getCurrentPosition(locationSettings:const LocationSettings(accuracy:LocationAccuracy.high,timeLimit:Duration(seconds:12)));
      if(!mounted||!enabled||!foreground)return;
      final age=DateTime.now().difference(p.timestamp);
      if(p.accuracy>200||age>const Duration(seconds:20)||age< const Duration(seconds:-5)){
        setState(()=>message='Esperando una posición GPS reciente y precisa.');return;
      }
      await widget.api.post(path,body:{'latitude':p.latitude,'longitude':p.longitude,'accuracy':p.accuracy,
        'capturedAt':p.timestamp.millisecondsSinceEpoch~/1000});
      shared=true;
      if(mounted&&enabled)setState(()=>message='Ubicación compartida con el cliente.');
    }catch(_){if(mounted&&enabled)setState(()=>message='Sin confirmación de ubicación. Reintentaremos en pantalla.');}
  }
  Future<void> stop()async{
    if(stopping)return;
    enabled=false;permissionReady=false;stopping=true;timer?.cancel();
    if(mounted)setState(()=>message='Deteniendo ubicación…');
    await flight;
    try{
      // A timed-out request may have reached the server; revoke even if
      // no successful response was received.
      if(lastAttempt!=null)await widget.api.delete(path);
      shared=false;
      if(mounted)setState(()=>message='Ubicación desactivada.');
    }catch(_){if(mounted)setState(()=>message='No se confirmó la desconexión; la última posición caduca automáticamente.');}
    finally{stopping=false;lastAttempt=null;if(mounted)setState((){});}
  }
  @override void dispose(){
    WidgetsBinding.instance.removeObserver(this);timer?.cancel();
    final revoke=enabled||shared||lastAttempt!=null;enabled=false;
    if(revoke&&!stopping){
      final pending=flight;final api=widget.api;final url=path;
      unawaited(()async{try{await pending;await api.delete(url);}catch(_){}}());
    }
    super.dispose();
  }
  @override Widget build(BuildContext context)=>Padding(padding:const EdgeInsets.only(top:8),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
    Text(message),
    const Text('Solo mientras la app está abierta. Se detiene al salir.'),
    OutlinedButton.icon(onPressed:stopping?null:enabled?stop:start,icon:Icon(enabled?Icons.location_off:Icons.my_location),
      label:Text(enabled?'Detener ubicación':'Compartir GPS')),
  ]));
}
