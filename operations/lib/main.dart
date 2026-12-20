import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'api.dart';

const title=restaurant?'Restaurantes':admin?'Control':'Repartidores';
void main()=>runApp(MaterialApp(debugShowCheckedModeBanner:false,locale:const Locale('es'),supportedLocales:const [Locale('es')],localizationsDelegates:GlobalMaterialLocalizations.delegates,theme:skin(Brightness.light),darkTheme:skin(Brightness.dark),home:const Desk()));
ThemeData skin(Brightness b)=>ThemeData(useMaterial3:true,colorScheme:ColorScheme.fromSeed(seedColor:const Color(0xffdf501f),brightness:b),inputDecorationTheme:InputDecorationTheme(filled:true,border:OutlineInputBorder(borderRadius:BorderRadius.circular(17),borderSide:BorderSide.none)),filledButtonTheme:FilledButtonThemeData(style:FilledButton.styleFrom(minimumSize:const Size(0,48))));
class Desk extends StatefulWidget{
 const Desk({super.key});
 @override State<Desk> createState()=>_Desk();
}
class _Desk extends State<Desk>{
 final api=ApiClient(),mail=TextEditingController(),secret=TextEditingController();
 bool busy=false,boot=true; String? error; Json data={},caps={};int page=0;
 @override void initState(){super.initState();run(()async{if(await api.restore())await fetch();});}
 @override void dispose(){mail.dispose();secret.dispose();super.dispose();}
 Future<void> run(Future<void> Function() action)async{
  if(busy)return;
  setState((){busy=true;error=null;});
  try{await action();}on ApiException catch(e){
   if(e.status==401&&api.signedIn){try{await api.signOut();}catch(_){}data={};caps={};}
   error=e.status==409?'El pedido cambió. Actualizá la lista.':e.status==403?'Tu cuenta no tiene acceso a esta función.':e.code=='INVALID_PIN'?'PIN incorrecto. Verificá con el cliente.':e.friendly;
  }catch(_){error='No pudimos completar la operación. Revisá tu conexión y actualizá.';}
  finally{if(mounted)setState((){busy=false;boot=false;});}
 }
 Future<void> fetch()async{
  const root='/api/v1/';
  final path=admin?'admin/overview':restaurant?['restaurant/orders?view=active','restaurant/orders?view=kitchen','restaurant/products'][page]:['courier/orders','courier/history'][page];
  final next=await api.get(root+path);
  if(restaurant)caps=await api.get('${root}restaurant/capabilities');
  data=next;
 }
 void login()=>run(()async{
  final value=secret.text;secret.clear();
  await api.password('login',admin?{'code':value.trim()}:{'email':mail.text.trim(),'password':value});
  await fetch();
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
   Text('#$n  ·  $status',style:Theme.of(context).textTheme.titleMedium),
   if(o['restaurantName']!=null)Text(o['restaurantName'].toString()),
   if(o['deliveryMethod']!=null)Text(o['deliveryMethod']=='pickup'?'Recoger en local':'A domicilio'),
   for(final line in jsonRows(o['items']))Text("${line['qty']} × ${line['name']}   ${(line['extras'] as List? ?? []).join(', ')}"),
   for(final k in ['note','pickupAddress','deliveryAddress'])if(o[k]!=null)Text(o[k].toString()),
   if(o['earningsMinor'] is num)Text("Ganancia ${lempiras(o['earningsMinor'])}"),
   if(o['totalMinor'] is num)Text(lempiras(o['totalMinor'])),
   if(!restaurant&&o['deliveryFeeMinor'] is num)Text("Envío ${lempiras(o['deliveryFeeMinor'])}"),
   const SizedBox(height:8),Wrap(spacing:8,runSpacing:6,children:actions)
  ])));
 }
 List<Widget> panel(){
  if(admin)return [heading('Resumen de operaciones'),for(final x in [['restaurants','open','Restaurantes abiertos'],['restaurants','affiliated','Negocios afiliados'],['orders','active','Pedidos activos'],['couriers','available','Repartidores disponibles'],['today','orders','Pedidos de hoy'],['today','delivered','Entregados hoy'],['alerts','lockedPins','PIN bloqueados']])Card(child:ListTile(title:Text(x[2]),trailing:Text(jsonObject(data[x[0]])[x[1]]?.toString()??'—',style:Theme.of(context).textTheme.headlineSmall)))];
  final available=jsonObject(data['profile'])['available']==1;
  return [
   if(restaurant)...[heading(api.shopName),Wrap(spacing:8,children:[for(final e in {'open':'Abierto','paused':'Pausado','closed':'Cerrado'}.entries)ChoiceChip(label:Text(e.value),selected:caps['onlineState']==e.key,onSelected:busy?null:(_)=>change(e.value,'restaurant/availability',{'state':e.key}))])],
   if(!restaurant&&page==0&&data['profile']!=null)SwitchListTile(title:const Text('Disponible para entregas'),value:available,onChanged:busy?null:(v)=>change(v?'Conectarme':'Desconectarme','courier/availability',{'available':v})),
   if(restaurant&&page==2)...[heading('Menú'),for(final p in jsonRows(data['products']))Card(child:ListTile(title:Text(p['name'].toString()),subtitle:Text(p['category']?.toString()??''),trailing:Text(lempiras(minor(p['price_minor']??p['priceMinor'])))))]
   else ...[if(jsonRows(data['available']).isNotEmpty)heading('Ofertas'),for(final o in jsonRows(data['available']))order(o,offer:true),
   heading(page==0?'Pedidos activos':restaurant?'Cocina':'Historial'),
   if(!busy&&error==null&&jsonRows(data['orders']).isEmpty)const Text('Sin pedidos en esta vista.'),
   for(final o in jsonRows(data['orders']))order(o)]
  ];
 }
 @override Widget build(BuildContext context){
 final signed=api.signedIn;
 return Scaffold(appBar:AppBar(title:const Text(title),actions:[if(signed)...[IconButton(tooltip:'Actualizar',onPressed:busy?null:()=>run(fetch),icon:const Icon(Icons.refresh)),IconButton(tooltip:'Cerrar sesión',onPressed:busy?null:()=>run(()async{data={};caps={};page=0;await api.signOut();}),icon:const Icon(Icons.logout))]]),
 body:SafeArea(child:Center(child:ConstrainedBox(constraints:const BoxConstraints(maxWidth:640),child:RefreshIndicator(onRefresh:()=>run(signed?fetch:()async{if(await api.restore())await fetch();}),child:ListView(physics:const AlwaysScrollableScrollPhysics(),padding:const EdgeInsets.all(18),children:[
 if(busy)const LinearProgressIndicator(),
 if(error!=null)Text(error!,style:TextStyle(color:Theme.of(context).colorScheme.error)),
 if(!boot&&!signed)...[const SizedBox(height:30),Image.asset('assets/dvolada.png',height:118),heading('Ingresar a $title'),if(admin)const Text('Usá el código temporal generado en Control con tu cuenta autorizada.')else TextField(controller:mail,keyboardType:TextInputType.emailAddress,decoration:const InputDecoration(labelText:'Correo electrónico')),const SizedBox(height:14),TextField(controller:secret,obscureText:true,autocorrect:false,enableSuggestions:false,onSubmitted:(_)=>login(),decoration:InputDecoration(labelText:admin?'Código temporal':'Contraseña')),const SizedBox(height:18),FilledButton(onPressed:busy?null:login,child:const Text('Ingresar')),const SizedBox(height:18),const Text('Dvolada · Piloto de Pruebas',textAlign:TextAlign.center)],
 if(signed)...panel()
 ]))))),
 bottomNavigationBar:!signed||admin?null:NavigationBar(selectedIndex:page,onDestinationSelected:(i){if(!busy){page=i;data={};run(fetch);}},destinations:[const NavigationDestination(icon:Icon(Icons.receipt_long),label:'Pedidos'),NavigationDestination(icon:Icon(restaurant?Icons.soup_kitchen:Icons.history),label:restaurant?'Cocina':'Historial'),if(restaurant)const NavigationDestination(icon:Icon(Icons.menu_book),label:'Menú')]));
 }
}
