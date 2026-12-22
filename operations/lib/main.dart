import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter/rendering.dart';
import 'design.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'api.dart';
import 'push.dart';
import 'restaurant_task_bar.dart';
import 'native_modules.dart';
import 'failure_report.dart';
import 'courier_location.dart';

const title=restaurant?'Restaurantes':admin?'Control':'Repartidores';
void main() {
  WidgetsFlutterBinding.ensureInitialized();
  unawaited(SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge));
  runApp(const OperationsApp());
}
class OperationsApp extends StatefulWidget {
  const OperationsApp({super.key});
  @override
  State<OperationsApp> createState() => _OperationsAppState();
}
class _OperationsAppState extends State<OperationsApp> {
  ThemeMode mode = ThemeMode.system;
  bool themeChosen = false;
  @override
  void initState() {
    super.initState();
    ThemePreference.read().then((saved) {
      if (mounted && !themeChosen) setState(() => mode = saved);
    });
  }
  void chooseTheme(ThemeMode value) {
    themeChosen = true;
    setState(() => mode = value);
    unawaited(ThemePreference.write(value));
  }
  @override
  Widget build(BuildContext context) => MaterialApp(
    debugShowCheckedModeBanner: false,
    title: 'Dvolada $title · Pruebas',
    locale: const Locale('es'),
    supportedLocales: const [Locale('es')],
    localizationsDelegates: GlobalMaterialLocalizations.delegates,
    theme: dvoladaTheme(Brightness.light),
    darkTheme: dvoladaTheme(Brightness.dark),
    themeMode: mode,
    builder: dvoladaSystemChrome,
    home: Desk(switchTheme: () {
      final dark = mode == ThemeMode.dark ||
        (mode == ThemeMode.system &&
         View.of(context).platformDispatcher.platformBrightness == Brightness.dark);
      chooseTheme(dark ? ThemeMode.light : ThemeMode.dark);
    }),
  );
}
class Desk extends StatefulWidget{
 final VoidCallback switchTheme;
 const Desk({super.key, required this.switchTheme});
 @override State<Desk> createState()=>_Desk();
}
class _Desk extends State<Desk> with WidgetsBindingObserver {
 final api=ApiClient(),mail=TextEditingController(),secret=TextEditingController();
 late final push=NativePush(api);
 Timer? poll;
 Future<void>? pollFlight;
 DateTime? lastAttempt;
 bool pollFailed=false;
 bool foreground=true;
 DateTime? fetchedAt;
 bool busy=false,boot=true; String? error; Json data={},caps={};int page=0;
 bool navigationVisible=true, moduleOpen=false;
 bool get canManage=>['owner','manager'].contains(caps['staffRole']);
 bool get canKitchen=>canManage||caps['staffRole']=='kitchen';
 bool get canCash=>canManage||caps['staffRole']=='cashier';
 List<int> get restaurantDestinations=>[0,if(canKitchen)1,if(canManage)2,if(canCash)3];
 Future<void> openModule(Widget screen)async{
   if(moduleOpen||busy)return;
   setState(()=>moduleOpen=true);poll?.cancel();
   try{await Navigator.push<void>(context,MaterialPageRoute(builder:(_)=>screen));}
   finally{if(mounted){setState(()=>moduleOpen=false);schedulePoll();}}
 }
 Future<void> productEditor(Json? product)async{
   if(busy||moduleOpen)return;
   setState(()=>moduleOpen=true);poll?.cancel();
   try{await editProduct(context,api,product);}
   finally{if(mounted){setState(()=>moduleOpen=false);await run(fetch);}}
 }
 Future<void> reportFailure()async{
   if(busy||moduleOpen)return;
   setState(()=>moduleOpen=true);poll?.cancel();
   try{await showFailureReport(context,api,role);}
   finally{if(mounted){setState(()=>moduleOpen=false);schedulePoll();}}
 }
 bool onUserScroll(UserScrollNotification notification) {
   if( keepNavigationVisible(context) || notification.depth != 0 || notification.metrics.axis != Axis.vertical || notification.direction == ScrollDirection.idle) return false;
   final show = notification.direction == ScrollDirection.forward || notification.metrics.maxScrollExtent <= 0 || notification.metrics.pixels <= notification.metrics.minScrollExtent;
   if(mounted && show != navigationVisible) setState(() => navigationVisible = show);
   return false;
 }
 @override void initState(){super.initState();WidgetsBinding.instance.addObserver(this);run(()async{if(await api.restore()){await fetch();unawaited(push.refresh());}else{await push.disable();}});}
 @override void didChangeAppLifecycleState(AppLifecycleState state){
  foreground=state==AppLifecycleState.resumed;
  poll?.cancel();
  if(foreground&&api.signedIn){
   unawaited(push.refresh());
   final previous=lastAttempt??fetchedAt;
   if(previous==null||DateTime.now().difference(previous)>=pollInterval()) { unawaited(backgroundPoll()); }
   else schedulePoll();
  }
 }
 bool get shouldPoll => mounted&&foreground&&api.signedIn&&!busy&&!moduleOpen&&(admin||(restaurant?page<2:page==0));
 Duration pollInterval(){
  final active=jsonRows(data['orders']).isNotEmpty||jsonRows(data['available']).isNotEmpty||(!restaurant&&jsonObject(data['profile'])['available']==1)||restaurant&&caps['onlineState']=='open';
  return Duration(seconds:error!=null||pollFailed?60:admin?45:active?15:60);
 }
 void schedulePoll(){
  poll?.cancel();
  if(!shouldPoll||pollFlight!=null)return;
  poll=Timer(pollInterval(),(){unawaited(backgroundPoll());});
 }
 Future<void> backgroundPoll() async {
  if(!shouldPoll||pollFlight!=null)return;
  lastAttempt=DateTime.now();
  final owner=api.userId,view=page;
  final flight=fetch(background:true);
  pollFlight=flight;
  bool expired=false;
  try {
   await flight;pollFailed=false;
   if(mounted&&!busy)setState((){});
  } on ApiException catch(e){
   pollFailed=true;expired=e.status==401;
  } catch(_){pollFailed=true;}
  finally {
   pollFlight=null;
   if(expired&&mounted&&!busy&&api.userId==owner&&page==view){
    await run(()async{await push.disable();try{await api.signOut();}catch(_){}data={};caps={};page=0;navigationVisible=true;error='La sesión venció. Ingresá de nuevo.';});
   } else {schedulePoll();}
  }
 }
 @override void dispose(){WidgetsBinding.instance.removeObserver(this);poll?.cancel();push.dispose();mail.dispose();secret.dispose();super.dispose();}
 Future<void> run(Future<void> Function() action)async{
  if(busy||!mounted)return;
  poll?.cancel();
  setState((){busy=true;error=null;});
  try{final pending=pollFlight;if(pending!=null){try{await pending;}catch(_){}}if(mounted)await action();}on ApiException catch(e){
   if(e.status==401&&api.signedIn){await push.disable();try{await api.signOut();}catch(_){}data={};caps={};}
   error=e.status==409?'El pedido cambió. Actualizá la lista.':e.status==403?'Tu cuenta no tiene acceso a esta función.':e.code=='INVALID_PIN'?'PIN incorrecto. Verificá con el cliente.':e.friendly;
  }catch(_){error='No pudimos completar la operación. Revisá tu conexión y actualizá.';}
  finally{if(mounted){setState((){busy=false;boot=false;});schedulePoll();}}
 }
 Future<void> fetch({bool background=false})async{
  const root='/api/v1/';
  final path=admin?'admin/overview':restaurant?['restaurant/orders?view=active','restaurant/orders?view=kitchen','restaurant/products'][page]:['courier/orders','courier/history'][page];
  final owner=api.userId,view=page;
  final next=await api.get(root+path);
  if(background&&(!mounted||busy||moduleOpen||!foreground||owner!=api.userId||view!=page))return;
  if(restaurant&&(!background||caps.isEmpty)) {
   final nextCaps=await api.get('${root}restaurant/capabilities');
   if(background&&(!mounted||busy||!foreground||owner!=api.userId||view!=page))return;
   caps=nextCaps;
  }
  data=next;fetchedAt=DateTime.now();
 }
 void login()=>run(()async{
  final value=secret.text;secret.clear();
  await api.password('login',admin?{'code':value.trim()}:{'email':mail.text.trim(),'password':value});
  await fetch();
  unawaited(push.refresh());
 });
 Future<void> change(String name,String path,Json body,{bool post=false,bool pin=false})async{
  String code='';
  final ok=await showDialog<bool>(context:context,builder:(ctx)=>AlertDialog(title:Text(name),content:pin?TextField(autofocus:true,obscureText:true,keyboardType:TextInputType.number,maxLength:6,onChanged:(s)=>code=s,decoration:const InputDecoration(labelText:'PIN de entrega')):const Text('¿Confirmás este cambio en Pruebas?'),actions:[TextButton(onPressed:()=>Navigator.pop(ctx,false),child:const Text('Volver')),FilledButton(onPressed:()=>Navigator.pop(ctx,true),child:const Text('Confirmar'))]));
  if(ok!=true||!mounted)return;
  if(pin){if(!RegExp(r'^(?:[0-9]{4}|[0-9]{6})$').hasMatch(code)){setState(()=>error='El PIN debe tener cuatro o seis dígitos.');return;}body['pin']=code;}
  await run(()async{
   final url='/api/v1/$path';
   if(post){await api.post(url,body:body,idempotencyKey:uuid());}else{await api.patch(url,body:body,idempotencyKey:uuid());}
   data={};await fetch();
  });
 }
 Widget heading(String s)=>Padding(padding:const EdgeInsets.symmetric(vertical:14),child:Text(s,style:Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight:FontWeight.bold)));
 Widget button(String label,VoidCallback fn)=>FilledButton.tonal(onPressed:busy?null:fn,child:Text(label));
 Widget order(Json o,{bool offer=false}){
  final id=o['id'],status=o['status']??'Entregado',n=o['orderNumber'],v=o['version'];
  final path='$role/orders/$id';
  final next=restaurant?{'Pendiente':'Aceptado','Aceptado':'Preparando','Preparando':'Listo','Listo':o['deliveryMethod']=='pickup'?'Entregado':null}[status]:{'Listo':'Recogido','Recogido':'En camino','En camino':'En ubicación'}[status];
  final version={'expectedVersion':v};
  final actions=<Widget>[];
  if(page==0||restaurant&&page==1){
   if(offer){actions.add(button('Tomar pedido',()=>change('Tomar #$n','$path/take',version,post:true)));}
   else if(!restaurant&&o['courierResponse']=='offered'){
    for(final a in ['accept','reject']){final label=a=='accept'?'Aceptar':'Rechazar';actions.add(button(label,()=>change('$label #$n','$path/offer',{...version,'action':a},post:true)));}
   }else if(restaurant||o['courierResponse']=='accepted'){
    if(next!=null)actions.add(button(next=='Aceptado'?'Aceptar':'Marcar $next',()=>change('#$n · $next','$path/status',{...version,'status':next})));
    if(restaurant&&status=='Pendiente')actions.add(button('Rechazar',()=>change('Rechazar #$n','$path/status',{...version,'status':'Rechazado'})));
    if(!restaurant&&status=='En ubicación')actions.add(button('Validar PIN',()=>change('Entregar #$n','$path/deliver',version,pin:true,post:true)));
   }
  }
  if(restaurant&&page==0)actions.add(button('Ver detalle',()=>run(()async{
   final detail=jsonObject((await api.get('/api/v1/$path'))['order']);
   if(mounted)await showDialog<void>(context:context,builder:(ctx)=>AlertDialog(title:Text('Pedido #$n'),scrollable:true,content:Text([for(final line in jsonRows(detail['items']))"${line['quantity']} × ${line['name_snapshot']}",detail['note'],detail['deliveryAddress']].whereType<String>().join('\n')),actions:[TextButton(onPressed:()=>Navigator.pop(ctx),child:const Text('Cerrar'))]));
  })));
  return Card(child:Padding(padding:const EdgeInsets.all(16),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
   Wrap(spacing:10,runSpacing:6,crossAxisAlignment:WrapCrossAlignment.center,children:[
     Text('Pedido #$n',style:Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight:FontWeight.w700)),
     Chip(label:Text(status.toString()),backgroundColor:Theme.of(context).colorScheme.secondaryContainer,side:BorderSide.none),
   ]),
   if(o['restaurantName']!=null)Text(o['restaurantName'].toString()),
   if(o['deliveryMethod']!=null)Text(o['deliveryMethod']=='pickup'?'Recoger en local':'A domicilio'),
   for(final line in jsonRows(o['items']))Text("${line['qty']} × ${line['name']}   ${(line['extras'] as List? ?? []).join(', ')}"),
   for(final k in ['note','pickupAddress','deliveryAddress'])if(o[k]!=null)Text(o[k].toString()),
   if(o['earningsMinor'] is num)Text("Ganancia ${lempiras(o['earningsMinor'])}"),
   if(o['totalMinor'] is num)Text(lempiras(o['totalMinor'])),
   if(!restaurant&&o['deliveryFeeMinor'] is num)Text("Envío ${lempiras(o['deliveryFeeMinor'])}"),
   const SizedBox(height:8),Wrap(spacing:8,runSpacing:6,children:actions),
   if(!restaurant&&!offer&&page==0&&o['courierResponse']=='accepted'&&['En camino','En ubicación'].contains(status))CourierLocationPanel(key:ValueKey('gps-$id'),api:api,orderId:id.toString())
  ])));
 }
 List<Widget> panel(){
  if(admin)return [
    heading('Resumen de operaciones'),
    FilledButton.tonalIcon(onPressed:busy?null:()=>openModule(ControlReportsPage(api:api)),icon:const Icon(Icons.bug_report_outlined),label:const Text('Reportes de fallos')),
    LayoutBuilder(builder:(context,constraints){
      final columns=constraints.maxWidth>=900?4:constraints.maxWidth>=640?3:constraints.maxWidth>=300?2:1;
      final width=(constraints.maxWidth-(columns-1)*12)/columns;
      final metrics=[
        ('restaurants','open','Restaurantes abiertos',Icons.storefront_outlined),
        ('restaurants','affiliated','Negocios afiliados',Icons.business_outlined),
        ('orders','active','Pedidos activos',Icons.receipt_long_outlined),
        ('couriers','available','Repartidores disponibles',Icons.delivery_dining_outlined),
        ('today','orders','Pedidos de hoy',Icons.today_outlined),
        ('today','delivered','Entregados hoy',Icons.task_alt),
        ('alerts','lockedPins','PIN bloqueados',Icons.lock_outline),
      ];
      return Wrap(spacing:12,runSpacing:8,children:[
        for(final (group,key,label,icon) in metrics)
          SizedBox(width:width,child:Card(child:Padding(
            padding:const EdgeInsets.all(16),
            child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
              Icon(icon,color:Theme.of(context).colorScheme.primary),
              const SizedBox(height:10),
              Text(jsonObject(data[group])[key]?.toString()??'—',
                style:Theme.of(context).textTheme.headlineMedium?.copyWith(fontWeight:FontWeight.w700)),
              const SizedBox(height:6),
              Text(label,style:Theme.of(context).textTheme.bodyMedium),
            ]),
          ))),
      ]);
    }),
  ];
  final available=jsonObject(data['profile'])['available']==1;
  return [
   Align(alignment:Alignment.centerRight,child:TextButton.icon(onPressed:busy?null:reportFailure,icon:const Icon(Icons.bug_report_outlined),label:const Text('Reportar fallo'))),
   if(restaurant)...[heading(api.shopName),if(canManage)Wrap(spacing:8,children:[for(final e in {'open':'Abierto','paused':'Pausado','closed':'Cerrado'}.entries)ChoiceChip(label:Text(e.value),selected:caps['onlineState']==e.key,onSelected:busy?null:(_)=>change(e.value,'restaurant/availability',{'state':e.key}))])],
   if(!restaurant&&page==0&&data['profile']!=null)Card(child:SwitchListTile(secondary:Icon(available?Icons.delivery_dining:Icons.pause_circle_outline),title:Text(available?'Disponible para entregas':'No disponible'),subtitle:Text(available?'Podés recibir ofertas de pedidos.':'Activá tu disponibilidad para recibir ofertas.'),value:available,onChanged:busy?null:(v)=>change(v?'Conectarme':'Desconectarme','courier/availability',{'available':v}))),
   if(restaurant&&page==2)...[heading('Menú'),FilledButton.icon(onPressed:busy?null:()=>productEditor(null),icon:const Icon(Icons.add),label:const Text('Nuevo producto')),for(final p in jsonRows(data['products']))Card(child:ListTile(title:Text(p['name'].toString()),subtitle:Text('${p['category']??''} · ${p['available']==1||p['available']==true?'Disponible':'No disponible'}'),trailing:Text(lempiras(minor(p['price_minor']??p['priceMinor']))),onTap:busy?null:()=>productEditor(p)))]
   else ...[if(jsonRows(data['available']).isNotEmpty)heading('Ofertas'),for(final o in jsonRows(data['available']))order(o,offer:true),
   heading(page==0?'Pedidos activos':restaurant?'Cocina':'Historial'),
   if(!busy&&error==null&&jsonRows(data['orders']).isEmpty)const Text('Sin pedidos en esta vista.'),
   for(final o in jsonRows(data['orders']))order(o)]
  ];
 }
 @override Widget build(BuildContext context){
 final signed=api.signedIn;
 return Scaffold(appBar:AppBar(title:const Text('Dvolada $title'),actions:[IconButton(tooltip:'Cambiar tema',onPressed:widget.switchTheme,icon:Icon(Theme.of(context).brightness==Brightness.dark?Icons.light_mode_outlined:Icons.dark_mode_outlined)),if(signed)...[IconButton(tooltip:'Notificaciones',onPressed:()=>showPushSettings(context,push),icon:const Icon(Icons.notifications_outlined)),IconButton(tooltip:'Actualizar',onPressed:busy?null:()=>run(fetch),icon:const Icon(Icons.refresh)),IconButton(tooltip:'Cerrar sesión',onPressed:busy?null:()=>run(()async{data={};caps={};page=0;navigationVisible=true;await push.disable();await api.signOut();}),icon:const Icon(Icons.logout))]]),
 body:NotificationListener<UserScrollNotification>(onNotification:onUserScroll,child:SafeArea(child:Center(child:ConstrainedBox(constraints:BoxConstraints(maxWidth:signed?(admin?1120:900):480),child:RefreshIndicator(onRefresh:()=>run(signed?fetch:()async{if(await api.restore())await fetch();}),child:ListView(physics:const AlwaysScrollableScrollPhysics(),padding:const EdgeInsets.all(18),children:[
 if(busy)const LinearProgressIndicator(),
 if(error!=null)Text(error!,style:TextStyle(color:Theme.of(context).colorScheme.error)),
 if(!boot&&!signed)...[const SizedBox(height:30),Image.asset('assets/dvolada.png',height:118),heading('Ingresar a $title'),if(admin)const Text('Usá el código temporal generado en Control con tu cuenta autorizada.')else TextField(controller:mail,keyboardType:TextInputType.emailAddress,decoration:const InputDecoration(labelText:'Correo electrónico')),const SizedBox(height:14),TextField(controller:secret,obscureText:true,autocorrect:false,enableSuggestions:false,onSubmitted:(_)=>login(),decoration:InputDecoration(labelText:admin?'Código temporal':'Contraseña')),const SizedBox(height:18),if(error!=null)OutlinedButton(onPressed:busy?null:()=>run(()async{if(await api.restore()){await fetch();unawaited(push.refresh());}}),child:const Text('Reintentar sesión guardada')),FilledButton(onPressed:busy?null:login,child:const Text('Ingresar')),const SizedBox(height:18),const Text('Dvolada · Piloto de Pruebas',textAlign:TextAlign.center)],
 if(signed)...panel()
 ])))))),
 bottomNavigationBar:!signed||admin?null:AnimatedSize(duration:MediaQuery.disableAnimationsOf(context)?Duration.zero:const Duration(milliseconds:180),alignment:Alignment.bottomCenter,child:navigationVisible||keepNavigationVisible(context)?(restaurant?RestaurantTaskBar(destinations:restaurantDestinations,selectedIndex:page,onSelected:busy?null:(i){if(i==3){openModule(RestaurantCashPage(api:api));return;}if(i==page)return;page=i;navigationVisible=true;data={};run(fetch);}):NavigationBar(selectedIndex:page,labelBehavior:MediaQuery.sizeOf(context).width<360||MediaQuery.textScalerOf(context).scale(14)>18?NavigationDestinationLabelBehavior.onlyShowSelected:NavigationDestinationLabelBehavior.alwaysShow,onDestinationSelected:(i){if(!busy){page=i;navigationVisible=true;data={};run(fetch);}},destinations:[const NavigationDestination(icon:Icon(Icons.receipt_long),label:'Pedidos'),NavigationDestination(icon:Icon(restaurant?Icons.soup_kitchen:Icons.history),label:restaurant?'Cocina':'Historial'),] )):const SizedBox.shrink()));
 }
}
