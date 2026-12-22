import 'package:flutter/material.dart';
import 'api.dart';

const reportCategories = {
  'login':'Inicio de sesión', 'orders':'Pedidos', 'payments':'Pagos',
  'chat':'Chat', 'location':'Ubicación', 'notifications':'Notificaciones',
  'performance':'Rendimiento', 'other':'Otro',
};

Future<void> showFailureReport(BuildContext context, ApiClient api, String app) =>
  showDialog<void>(context:context,builder:(_)=>_FailureReport(api:api,app:app));

class _FailureReport extends StatefulWidget {
  const _FailureReport({required this.api,required this.app});
  final ApiClient api;
  final String app;
  @override State<_FailureReport> createState()=>_FailureReportState();
}
class _FailureReportState extends State<_FailureReport>{
  final detail=TextEditingController();
  String category='orders',key=uuid(),lastIntent='';
  bool busy=false;
  String? error;
  @override void dispose(){detail.dispose();super.dispose();}
  Future<void> send() async {
    final note=detail.text.trim();
    if(category=='other'&&note.length<8){setState(()=>error='Describí el fallo con al menos 8 caracteres.');return;}
    final intent='$category:$note';
    if(lastIntent!=intent){key=uuid();lastIntent=intent;}
    setState((){busy=true;error=null;});
    try{
      final result=await widget.api.post('/api/v1/${widget.app}/app-reports',body:{
        'category':category,'detail':note,'appVersion':'1.0.14+15'
      },idempotencyKey:key);
      if(!mounted)return;
      if(jsonObject(result['report'])['id']==null)throw StateError('Unconfirmed');
      final messenger=ScaffoldMessenger.of(context);
      Navigator.pop(context);
      messenger.showSnackBar(const SnackBar(content:Text('Reporte recibido por Dvolada Control.')));
    } on ApiException catch(e){if(mounted)setState(()=>error=e.friendly);}
    catch(_){if(mounted)setState(()=>error='No se confirmó el envío. Podés reintentar.');}
    finally{if(mounted)setState(()=>busy=false);}
  }
  @override Widget build(BuildContext context)=>PopScope(canPop:!busy,child:AlertDialog(
    title:const Text('Reportar un fallo'),scrollable:true,
    content:Column(mainAxisSize:MainAxisSize.min,crossAxisAlignment:CrossAxisAlignment.stretch,children:[
      DropdownButtonFormField<String>(initialValue:category,isExpanded:true,decoration:const InputDecoration(labelText:'Tipo de fallo'),
        items:[for(final e in reportCategories.entries)DropdownMenuItem(value:e.key,child:Text(e.value))],
        onChanged:busy?null:(v)=>setState(()=>category=v!)),
      const SizedBox(height:12),
      TextField(controller:detail,enabled:!busy,minLines:3,maxLines:5,maxLength:1600,decoration:const InputDecoration(labelText:'¿Qué ocurrió?',hintText:'No incluyás contraseñas, PIN ni datos de tarjetas.')),
      if(error!=null)Text(error!,style:TextStyle(color:Theme.of(context).colorScheme.error)),
      if(busy)const LinearProgressIndicator(),
    ]),actions:[TextButton(onPressed:busy?null:()=>Navigator.pop(context),child:const Text('Cancelar')),
      FilledButton(onPressed:busy?null:send,child:const Text('Enviar reporte'))],
  ));
}
