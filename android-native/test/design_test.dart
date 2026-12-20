import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:dvolada_cliente/core/design.dart';

void main() {
  for (final brightness in Brightness.values) {
    test('Dvolada chrome and surfaces follow $brightness', () {
      final theme = dvoladaTheme(brightness);
      final style = dvoladaSystemStyle(theme.colorScheme);
      final icons = brightness == Brightness.dark
          ? Brightness.light : Brightness.dark;
      expect(style.statusBarIconBrightness, icons);
      expect(style.systemNavigationBarIconBrightness, icons);
      expect(style.statusBarColor, Colors.transparent);
      expect(style.systemNavigationBarColor, theme.colorScheme.surface);
      expect(theme.navigationBarTheme.elevation, 0);
      expect(theme.scaffoldBackgroundColor, theme.colorScheme.surface);
    });
  }
}
