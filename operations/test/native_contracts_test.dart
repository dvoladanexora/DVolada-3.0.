import 'package:flutter_test/flutter_test.dart';
import 'package:dvolada_cliente/native_modules.dart';
void main(){
  test('money conversion is exact and bounded',(){
    expect(parseMoney('1.09'),109);
    expect(parseMoney('25,5'),2550);
    expect(parseMoney('0'),0);
    expect(parseMoney('1000000'),100000000);
    for(final raw in ['-1','1.001','1e3','1000000.01','','.99']){expect(parseMoney(raw),isNull);}
  });
  test('Honduras day starts at 06 UTC',(){
    expect(hondurasEpoch(DateTime(2026,12,21)),DateTime.utc(2026,12,21,6).millisecondsSinceEpoch~/1000);
  });
}