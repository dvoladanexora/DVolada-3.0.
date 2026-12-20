import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

SystemUiOverlayStyle dvoladaSystemStyle(ColorScheme colors) {
  final dark = colors.brightness == Brightness.dark;
  final icons = dark ? Brightness.light : Brightness.dark;
  return SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    statusBarIconBrightness: icons,
    statusBarBrightness: colors.brightness,
    systemStatusBarContrastEnforced: false,
    systemNavigationBarColor: colors.surface,
    systemNavigationBarDividerColor: Colors.transparent,
    systemNavigationBarIconBrightness: icons,
    systemNavigationBarContrastEnforced: false,
  );
}

ThemeData dvoladaTheme(Brightness brightness) {
  final dark = brightness == Brightness.dark;
  final colors = ColorScheme.fromSeed(
    seedColor: const Color(0xffed5b28),
    brightness: brightness,
  ).copyWith(
    primary: dark ? const Color(0xffff9b6d) : const Color(0xffaf300b),
    onPrimary: dark ? const Color(0xff321000) : Colors.white,
  );
  final fieldBorder = OutlineInputBorder(
    borderRadius: BorderRadius.circular(16),
    borderSide: BorderSide(color: colors.outlineVariant),
  );
  return ThemeData(
    useMaterial3: true,
    colorScheme: colors,
    scaffoldBackgroundColor: colors.surface,
    appBarTheme: AppBarTheme(
      backgroundColor: colors.surface,
      foregroundColor: colors.onSurface,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0,
      systemOverlayStyle: dvoladaSystemStyle(colors),
      centerTitle: false,
      titleTextStyle: TextStyle(color: colors.onSurface, fontSize: 20,
        fontWeight: FontWeight.w700),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: colors.surface,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      height: 68,
      indicatorColor: colors.primaryContainer,
      indicatorShape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
      ),
      labelTextStyle: WidgetStatePropertyAll(
        TextStyle(fontSize: 12, fontWeight: FontWeight.w600,
          color: colors.onSurface),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: colors.surfaceContainerLow,
      border: fieldBorder,
      enabledBorder: fieldBorder,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(0, 48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      ),
    ),
    cardTheme: CardThemeData(
      color: colors.surfaceContainerLow,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      margin: const EdgeInsets.symmetric(vertical: 6),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(20),
        side: BorderSide(color: colors.outlineVariant),
      ),
    ),
  );
}

class ThemePreference {
  static const _storage = FlutterSecureStorage();
  static const _key = 'dvolada.theme.v1';
  static Future<ThemeMode> read() async {
    try {
      return switch (await _storage.read(key: _key)) {
        'light' => ThemeMode.light, 'dark' => ThemeMode.dark, _ => ThemeMode.system,
      };
    } catch (_) { return ThemeMode.system; }
  }
  static Future<void> write(ThemeMode mode) async {
    try { await _storage.write(key: _key, value: mode.name); } catch (_) {}
  }
}

bool keepNavigationVisible(BuildContext context) =>
    MediaQuery.sizeOf(context).width >= 720 ||
    MediaQuery.accessibleNavigationOf(context) ||
    MediaQuery.viewInsetsOf(context).bottom > 0 ||
    MediaQuery.textScalerOf(context).scale(14) > 18;

Widget dvoladaSystemChrome(BuildContext context, Widget? child) =>
    AnnotatedRegion<SystemUiOverlayStyle>(
      value: dvoladaSystemStyle(Theme.of(context).colorScheme),
      child: ColoredBox(color: Theme.of(context).colorScheme.surface,
        child: child ?? const SizedBox.shrink()),
    );
