import 'package:flutter/material.dart';

/// Uses exactly the destinations supplied by the restaurant screen, with equal
/// flexible hit areas. No empty slots are reserved for unsupported features.
class RestaurantTaskBar extends StatelessWidget {
  const RestaurantTaskBar({super.key,required this.selectedIndex,required this.onSelected,this.destinations=const [0,1,2,3]});
  final int selectedIndex;
  final List<int> destinations;
  final ValueChanged<int>? onSelected;
  static const labels=['Pedidos','Cocina','Menú','Caja'];
  static const icons=[Icons.receipt_long,Icons.soup_kitchen,Icons.menu_book,Icons.point_of_sale];

  @override
  Widget build(BuildContext context) {
    final colors=Theme.of(context).colorScheme;
    return Material(
      color:colors.surface,
      child:SafeArea(top:false,child:LayoutBuilder(builder:(context,box){
        final horizontal=box.maxWidth>=600&&MediaQuery.textScalerOf(context).scale(14)<=21;
        return Padding(padding:const EdgeInsets.symmetric(horizontal:6,vertical:4),
          child:Row(crossAxisAlignment:CrossAxisAlignment.center,children:[
            for(final i in destinations)Expanded(
              child:Padding(padding:const EdgeInsets.symmetric(horizontal:2),
                child:Semantics(button:true,selected:selectedIndex==i,
                  child:Material(
                    color:selectedIndex==i?colors.primaryContainer:Colors.transparent,
                    borderRadius:BorderRadius.circular(18),
                    child:InkWell(
                      key:ValueKey('restaurant-task-$i'),
                      borderRadius:BorderRadius.circular(18),
                      onTap:onSelected==null?null:()=>onSelected!(i),
                      child:ConstrainedBox(constraints:const BoxConstraints(minHeight:56),
                        child:Padding(padding:const EdgeInsets.symmetric(horizontal:4,vertical:6),
                          child:horizontal?Row(mainAxisAlignment:MainAxisAlignment.center,children:[
                            Icon(icons[i],size:23,color:selectedIndex==i?colors.onPrimaryContainer:colors.onSurface),
                            const SizedBox(width:6),
                            Flexible(child:_label(context,i)),
                          ]):Column(mainAxisSize:MainAxisSize.min,mainAxisAlignment:MainAxisAlignment.center,children:[
                            Icon(icons[i],size:23,color:selectedIndex==i?colors.onPrimaryContainer:colors.onSurface),
                            const SizedBox(height:3),
                            _label(context,i),
                          ]),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ]),
        );
      })),
    );
  }
  Widget _label(BuildContext context,int i){
    final colors=Theme.of(context).colorScheme;
    return Text(labels[i],textAlign:TextAlign.center,
      style:Theme.of(context).textTheme.labelMedium?.copyWith(fontWeight:FontWeight.w600,
        color:selectedIndex==i?colors.onPrimaryContainer:colors.onSurface));
  }
}
