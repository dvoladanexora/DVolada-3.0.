import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:dvolada_cliente/core/design.dart';

void main(){
  TestWidgetsFlutterBinding.ensureInitialized();
  test('theme preference survives a fresh read',() async {
    FlutterSecureStorage.setMockInitialValues({});
    expect(await ThemePreference.read(),ThemeMode.system);
    await ThemePreference.write(ThemeMode.dark);
    expect(await ThemePreference.read(),ThemeMode.dark);
    await ThemePreference.write(ThemeMode.light);
    expect(await ThemePreference.read(),ThemeMode.light);
  });
  test('dark/light system bars use matching icons and no divider',(){
    for(final brightness in Brightness.values){
      final colors=dvoladaTheme(brightness).colorScheme;
      final style=dvoladaSystemStyle(colors);
      expect(style.statusBarColor,Colors.transparent);
      expect(style.systemNavigationBarDividerColor,Colors.transparent);
      expect(style.systemNavigationBarIconBrightness,brightness==Brightness.dark?Brightness.light:Brightness.dark);
      expect(style.systemNavigationBarContrastEnforced,false);
      expect(style.systemStatusBarContrastEnforced,false);
    }
  });
}
