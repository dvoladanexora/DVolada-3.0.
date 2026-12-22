import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:dvolada_cliente/restaurant_task_bar.dart';

void main(){
  for(final brightness in Brightness.values){
    for(final width in [320.0,360.0,480.0,768.0,1200.0]){
      for(final scale in [1.0,2.0]){
        testWidgets('restaurant task bar ${brightness.name} ${width.toInt()} x ${scale}',(tester)async{
          tester.view.physicalSize=Size(width,760);
          tester.view.devicePixelRatio=1;
          addTearDown(tester.view.resetPhysicalSize);
          addTearDown(tester.view.resetDevicePixelRatio);
          int? selection;
          await tester.pumpWidget(MaterialApp(theme:ThemeData(brightness:brightness,useMaterial3:true),
            home:MediaQuery(data:MediaQueryData(size:Size(width,760),textScaler:TextScaler.linear(scale),padding:const EdgeInsets.only(bottom:24)),child:Scaffold(body:const SizedBox.expand(),bottomNavigationBar:RestaurantTaskBar(selectedIndex:1,onSelected:(i){selection=i;})))));
          await tester.pumpAndSettle();
          final rects=[for(int i=0;i<4;i++)tester.getRect(find.byKey(ValueKey('restaurant-task-$i')))];
          expect(rects[0].left,closeTo(8,0.5));
          expect(rects.last.right,closeTo(width-8,0.5));
          for(int i=0;i<4;i++){
            expect(rects[i].width,closeTo(rects[0].width,0.5));
            expect(rects[i].height,greaterThanOrEqualTo(48));
            expect(find.text(RestaurantTaskBar.labels[i]),findsOneWidget);
            if(i>0)expect(rects[i].left-rects[i-1].right,closeTo(4,0.5));
          }
          await tester.tap(find.byKey(const ValueKey('restaurant-task-3')));
          expect(selection,3);
          expect(tester.takeException(),isNull);
        });
      }
    }
  }
}
