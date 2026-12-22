import 'dart:async';
import 'package:flutter/material.dart';
import 'api.dart';
import 'failure_report.dart';

int? parseMoney(String raw) {
  final match=RegExp(r'^(\d{1,7})(?:[.,](\d{1,2}))?$').firstMatch(raw.trim());
  if(match==null)return null;
  final value=int.parse(match[1]!)*100+int.parse((match[2]??'').padRight(2,'0'));
  return value<=100000000?value:null;
}
const paymentLabels={'cash':'Efectivo','transfer':'Transferencia','external_card':'Tarjeta externa'};
String moneyText(Object? value)=>lempiras(minor(value));
String errorMessage(Object e)=>e is ApiException?e.friendly:'No se confirmó la operación. Revisá la conexión y actualizá.';
int hondurasEpoch(DateTime date)=>DateTime.utc(date.year,date.month,date.day,6).millisecondsSinceEpoch~/1000;
DateTime todayHN(){final x=DateTime.now().toUtc().subtract(const Duration(hours:6));return DateTime(x.year,x.month,x.day);}
String dateLabel(DateTime d)=>'${d.day}/${d.month}/${d.year}';
Future<bool> confirm(BuildContext context,String title,String text)async=>
  await showDialog<bool>(context:context,builder:(c)=>AlertDialog(title:Text(title),content:Text(text),actions:[
    TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancelar')),
    FilledButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Confirmar')),
  ]))==true;

Future<bool?> editProduct(BuildContext context,ApiClient api,Json? product)=>showDialog<bool>(
  context:context,builder:(_)=>_ProductEditor(api:api,product:product));
class _ProductEditor extends StatefulWidget{
  const _ProductEditor({required this.api,required this.product});
  final ApiClient api; final Json? product;
  @override State<_ProductEditor> createState()=>_ProductEditorState();
}
class _ProductEditorState extends State<_ProductEditor>{
  late final name=TextEditingController(text:widget.product?['name']?.toString()??'');
  late final category=TextEditingController(text:widget.product?['category']?.toString()??'');
  late final description=TextEditingController(text:widget.product?['description']?.toString()??'');
  late final price=TextEditingController(text:widget.product==null?'':(minor(widget.product?['price_minor'])/100).toStringAsFixed(2));
  late bool available=widget.product==null||widget.product?['available']==1||widget.product?['available']==true;
  bool busy=false;String? error;
  @override void dispose(){name.dispose();category.dispose();description.dispose();price.dispose();super.dispose();}
  Future<void> save()async{
    final amount=parseMoney(price.text);
    if(name.text.trim().length<2||amount==null){setState(()=>error='Ingresá un nombre y un precio válido (hasta L 1,000,000).');return;}
    final body={'name':name.text.trim(),'priceMinor':amount,'available':available,'category':category.text.trim(),'description':description.text.trim()};
    setState((){busy=true;error=null;});
    try{
      if(widget.product==null){await widget.api.post('/api/v1/restaurant/products',body:body);}
      else{await widget.api.patch('/api/v1/restaurant/products/${widget.product!["id"]}',body:body);}
      if(mounted)Navigator.pop(context,true);
    }catch(e){if(mounted)setState(()=>error=widget.product==null?'No se confirmó la creación. Cerrá y actualizá el menú antes de intentarlo otra vez.':errorMessage(e));}
    finally{if(mounted)setState(()=>busy=false);}
  }
  @override Widget build(BuildContext context)=>PopScope(canPop:!busy,child:AlertDialog(scrollable:true,
    title:Text(widget.product==null?'Nuevo producto':'Editar producto'),
    content:Column(mainAxisSize:MainAxisSize.min,children:[
      TextField(controller:name,enabled:!busy,maxLength:150,decoration:const InputDecoration(labelText:'Nombre')),
      TextField(controller:price,enabled:!busy,keyboardType:const TextInputType.numberWithOptions(decimal:true),decoration:const InputDecoration(labelText:'Precio (L)')),
      TextField(controller:category,enabled:!busy,maxLength:60,decoration:const InputDecoration(labelText:'Categoría')),
      TextField(controller:description,enabled:!busy,maxLength:220,maxLines:3,decoration:const InputDecoration(labelText:'Descripción')),
      SwitchListTile(contentPadding:EdgeInsets.zero,title:const Text('Disponible'),value:available,onChanged:busy?null:(v)=>setState(()=>available=v)),
      if(error!=null)Text(error!,style:TextStyle(color:Theme.of(context).colorScheme.error)),
      if(busy)const LinearProgressIndicator(),
    ]),actions:[TextButton(onPressed:busy?null:()=>Navigator.pop(context,false),child:const Text('Cerrar')),FilledButton(onPressed:busy||(widget.product==null&&error!=null&&error!.startsWith('No se confirmó'))?null:save,child:const Text('Guardar'))]));
}

class RestaurantCashPage extends StatefulWidget{
  const RestaurantCashPage({super.key,required this.api});
  final ApiClient api;
  @override State<RestaurantCashPage> createState()=>_RestaurantCashPageState();
}
class _RestaurantCashPageState extends State<RestaurantCashPage>{
  final amount=TextEditingController();
  Json? cash,report; List<Json> orders=[];List<String> methods=[];String? order,method,cursor,error,notice;
  bool busy=false;String pendingIntent='',pendingKey='';
  DateTime from=todayHN(),until=todayHN();
  @override void initState(){super.initState();unawaited(load());}
  @override void dispose(){amount.dispose();super.dispose();}
  ApiClient get api=>widget.api;
  Future<void> work(Future<void> Function() action)async{
    if(busy||!mounted)return;
    setState((){busy=true;error=null;});
    try{await action();}catch(e){if(mounted)setState(()=>error=errorMessage(e));}
    finally{if(mounted)setState(()=>busy=false);}
  }
  Future<void> refresh()async{
    final result=await api.get('/api/v1/restaurant/cash');
    if(!mounted)return;
    cash=result;
    if(result['shift']!=null){
      final config=await api.get('/api/v1/restaurant/profile');
      final values=jsonObject(config['profile'])['paymentMethods'];
      methods=values is List?values.whereType<String>().where(paymentLabels.containsKey).toList():[];
      if(!methods.contains(method))method=methods.firstOrNull;
      await readOrders(false);
    }else{orders=[];cursor=null;order=null;}
  }
  Future<void> readOrders(bool more)async{
    final page=await api.get('/api/v1/restaurant/orders?view=unrecorded'+(more&&cursor!=null?'&cursor=${Uri.encodeQueryComponent(cursor!)}':''));
    if(!mounted)return;
    orders=[if(more)...orders,...jsonRows(page['orders'])];cursor=page['nextCursor']?.toString();
    if(!orders.any((o)=>o['id']==order))order=null;
  }
  Future<void> load()=>work(refresh);
  Future<void> save(String action,Json body)async{
    if(!await confirm(context,{'open':'Abrir jornada','sale':'Registrar venta','close':'Cerrar jornada'}[action]!,
      action=='sale'?'Registrá únicamente un cobro que ya recibiste. Dvolada no procesa el pago.':'¿Confirmás esta operación de caja en Pruebas?'))return;
    if(!mounted)return;
    await work(()async{
      final intent='$action:$body';
      if(intent!=pendingIntent){pendingIntent=intent;pendingKey=uuid();}
      await api.post('/api/v1/restaurant/cash/$action',body:body,idempotencyKey:pendingKey);
      if(!mounted)return;
      pendingIntent='';pendingKey='';amount.clear();order=null;report=null;
      notice={'open':'Jornada abierta.','sale':'Venta registrada.','close':'Jornada cerrada.'}[action];
      await refresh();
    });
  }
  Future<void> pickDate(bool start)async{
    final d=await showDatePicker(context:context,initialDate:start?from:until,firstDate:DateTime(2020),lastDate:todayHN());
    if(d!=null&&mounted)setState((){if(start){from=d;}else{until=d;}report=null;});
  }
  Future<void> query()=>work(()async{
    final a=hondurasEpoch(from),b=hondurasEpoch(until)+86400;
    if(b<=a||b-a>93*86400){error='Elegí un período de hasta 93 días.';return;}
    final result=await api.get('/api/v1/restaurant/report?from=$a&until=$b');
    if(mounted)report=result;
  });
  @override Widget build(BuildContext context){
    final shift=jsonObject(cash?['shift']);
    final textStyle=Theme.of(context).textTheme.titleLarge;
    return Scaffold(appBar:AppBar(title:const Text('Caja'),actions:[IconButton(tooltip:'Actualizar caja',onPressed:busy?null:load,icon:const Icon(Icons.refresh))]),
      body:SafeArea(child:Center(child:ConstrainedBox(constraints:const BoxConstraints(maxWidth:780),child:ListView(padding:const EdgeInsets.all(18),children:[
      if(busy)const LinearProgressIndicator(),
      if(error!=null)Text(error!,style:TextStyle(color:Theme.of(context).colorScheme.error)),
      if(notice!=null)Text(notice!),
      Text('Jornada de caja',style:textStyle),
      const Text('Registro de cobros realizados fuera de Dvolada.'),
      if(cash!=null&&shift.isEmpty)...[
        TextField(controller:amount,enabled:!busy,keyboardType:const TextInputType.numberWithOptions(decimal:true),decoration:const InputDecoration(labelText:'Fondo inicial (L)')),
        FilledButton(onPressed:busy?null:(){final value=parseMoney(amount.text);if(value==null){setState(()=>error='Fondo inválido.');return;}save('open',{'openingMinor':value});},child:const Text('Abrir jornada')),
      ],
      if(shift.isNotEmpty)...[
        Text('Jornada abierta · Fondo ${moneyText(shift["opening_minor"])}'),
        const SizedBox(height:12),Text('Pendientes de cobro',style:textStyle),
        if(orders.isEmpty)const Text('No hay pedidos entregados sin registrar.'),
        if(orders.isNotEmpty)DropdownButtonFormField<String>(key:ValueKey('order-$order'),initialValue:order,isExpanded:true,decoration:const InputDecoration(labelText:'Pedido entregado'),
          items:[for(final o in orders)DropdownMenuItem(value:o['id'].toString(),child:Text('#${o["orderNumber"]} · ${moneyText(o["totalMinor"])}',overflow:TextOverflow.ellipsis))],
          onChanged:busy?null:(v)=>setState(()=>order=v)),
        if(cursor!=null)TextButton(onPressed:busy?null:()=>work(()=>readOrders(true)),child:const Text('Cargar más pedidos')),
        if(methods.isNotEmpty)DropdownButtonFormField<String>(key:ValueKey('method-$method'),initialValue:method,isExpanded:true,decoration:const InputDecoration(labelText:'Método de cobro'),items:[for(final m in methods)DropdownMenuItem(value:m,child:Text(paymentLabels[m]!))],onChanged:busy?null:(v)=>setState(()=>method=v)),
        FilledButton(onPressed:busy||order==null||method==null?null:()=>save('sale',{'shiftId':shift['id'],'orderId':order,'method':method}),child:const Text('Registrar venta')),
        const SizedBox(height:16),Text('Arqueo',style:textStyle),
        TextField(controller:amount,enabled:!busy,keyboardType:const TextInputType.numberWithOptions(decimal:true),decoration:const InputDecoration(labelText:'Efectivo contado (L)')),
        OutlinedButton(onPressed:busy?null:(){final value=parseMoney(amount.text);if(value==null){setState(()=>error='Monto contado inválido.');return;}save('close',{'shiftId':shift['id'],'countedMinor':value});},child:const Text('Cerrar jornada')),
      ],
      if(jsonRows(cash?['history']).isNotEmpty)...[
        Text('Jornadas cerradas',style:textStyle),
        for(final row in jsonRows(cash?['history']))Card(child:ListTile(title:Text('Contado: ${moneyText(row["counted_minor"])}'),subtitle:Text('Esperado: ${moneyText(row["expected_cash_minor"])} · Diferencia: ${lempiras(minor(row["counted_minor"])-minor(row["expected_cash_minor"]))}'))),
      ],
      const Divider(),Text('Ventas por período',style:textStyle),
      Wrap(spacing:8,runSpacing:8,children:[OutlinedButton(onPressed:busy?null:()=>pickDate(true),child:Text('Desde ${dateLabel(from)}')),OutlinedButton(onPressed:busy?null:()=>pickDate(false),child:Text('Hasta ${dateLabel(until)}'))]),
      FilledButton.tonal(onPressed:busy?null:query,child:const Text('Consultar ventas')),
      if(report!=null)...[
        for(final t in jsonRows(report!['totals']))Card(child:ListTile(title:Text(paymentLabels[t['method']]??t['method'].toString()),subtitle:Text('${t["orders"]} ventas'),trailing:Text(moneyText(t['totalMinor'])))),
        if(report!['truncated']==true)const Text('Resultados parciales. Reducí el intervalo para consultar todas las ventas.'),
        if(jsonRows(report!['sales']).isEmpty)const Text('Sin ventas en el período.'),
        for(final row in jsonRows(report!['sales']))Card(child:ListTile(title:Text('Pedido #${row["order_number"]}'),subtitle:Text(paymentLabels[row['method']]??row['method'].toString()),trailing:Text(moneyText(row['total_minor'])))),
      ]
    ])))));
  }
}

class ControlReportsPage extends StatefulWidget{
  const ControlReportsPage({super.key,required this.api});
  final ApiClient api;
  @override State<ControlReportsPage> createState()=>_ControlReportsPageState();
}
class _ControlReportsPageState extends State<ControlReportsPage>{
  final states={'open':'Abiertos','review':'En revisión','resolved':'Resueltos'};
  String status='open';List<Json> reports=[];String? cursor,error;bool busy=false;
  @override void initState(){super.initState();unawaited(load());}
  Future<void> load({bool more=false})async{
    if(busy)return;
    setState((){busy=true;error=null;});
    try{
      final r=await widget.api.get('/api/v1/admin/control/app-reports?status=$status'+(more&&cursor!=null?'&before=${Uri.encodeQueryComponent(cursor!)}':''));
      if(mounted)setState((){reports=[if(more)...reports,...jsonRows(r['reports'])];cursor=r['next']?.toString();});
    }catch(e){if(mounted)setState(()=>error=errorMessage(e));}
    finally{if(mounted)setState(()=>busy=false);}
  }
  Future<void> decision(Json r,String target)async{
    final controller=TextEditingController();
    final result=await showDialog<String>(context:context,builder:(c)=>AlertDialog(scrollable:true,title:Text(target=='review'?'Marcar en revisión':'Resolver reporte'),content:target=='review'?const Text('¿Confirmás que estás revisando el fallo?'):TextField(controller:controller,maxLength:1600,minLines:3,maxLines:5,decoration:const InputDecoration(labelText:'Resolución (mínimo 8 caracteres)')),actions:[
      TextButton(onPressed:()=>Navigator.pop(c),child:const Text('Cancelar')),
      TextButton(onPressed:()=>Navigator.pop(c,controller.text.trim()),child:const Text('Confirmar'))]));
    controller.dispose();
    if(!mounted||result==null)return;
    if(target=='resolved'&&result.length<8){setState(()=>error='Describí la resolución con al menos 8 caracteres.');return;}
    setState((){busy=true;error=null;});
    try{await widget.api.patch('/api/v1/admin/control/app-reports/${r["id"]}',body:{'status':target,'resolution':result,'version':r['version']});}
    catch(e){if(mounted)setState(()=>error=errorMessage(e));}
    finally{if(mounted)setState(()=>busy=false);}
    if(mounted&&error==null)await load();
  }
  @override Widget build(BuildContext context)=>Scaffold(appBar:AppBar(title:const Text('Reportes de fallos'),actions:[IconButton(onPressed:busy?null:()=>load(),icon:const Icon(Icons.refresh),tooltip:'Actualizar')]),
    body:SafeArea(child:Center(child:ConstrainedBox(constraints:const BoxConstraints(maxWidth:840),child:ListView(padding:const EdgeInsets.all(16),children:[
      Wrap(spacing:8,children:[for(final e in states.entries)ChoiceChip(label:Text(e.value),selected:status==e.key,onSelected:busy?null:(_){setState((){status=e.key;reports=[];cursor=null;});load();})]),
      if(busy)const LinearProgressIndicator(),
      if(error!=null)Text(error!,style:TextStyle(color:Theme.of(context).colorScheme.error)),
      if(!busy&&reports.isEmpty)const Text('No hay reportes en esta vista.'),
      for(final r in reports)Card(child:Padding(padding:const EdgeInsets.all(14),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
        Text(reportCategories[r['category']]??r['category'].toString(),style:Theme.of(context).textTheme.titleMedium),
        Text('${r["app_role"]} · ${r["reporter_name"]??""} · ${r["app_version"]??""}'),
        if(r['restaurant_name']!=null)Text(r['restaurant_name'].toString()),
        Text(r['detail']?.toString()??''),
        if(r['resolution']!=null&&r['resolution'].toString().isNotEmpty)Text('Resolución: ${r["resolution"]}'),
        if(status!='resolved')Wrap(spacing:8,children:[
          if(status=='open')OutlinedButton(onPressed:busy?null:()=>decision(r,'review'),child:const Text('Revisar')),
          FilledButton.tonal(onPressed:busy?null:()=>decision(r,'resolved'),child:const Text('Resolver')),
        ])
      ]))),
      if(cursor!=null)OutlinedButton(onPressed:busy?null:()=>load(more:true),child:const Text('Cargar más')),
    ])))));
}
