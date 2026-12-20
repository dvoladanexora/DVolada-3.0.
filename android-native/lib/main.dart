import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'core/access_page.dart';
import 'core/api.dart';
import 'core/spot_page.dart';
import 'account/account_page.dart';
import 'orders/orders_page.dart';
import 'shop/shop_page.dart';

void main() => runApp(const DvoladaApp());

class DvoladaApp extends StatefulWidget {
  const DvoladaApp({super.key});
  @override
  State<DvoladaApp> createState() => _DvoladaAppState();
}

class _DvoladaAppState extends State<DvoladaApp> {
  ThemeMode mode = ThemeMode.system;
  ThemeData theme(Brightness b) {
    final colors =
        ColorScheme.fromSeed(
          seedColor: const Color(0xffed5b28),
          brightness: b,
        ).copyWith(
          primary: b == Brightness.dark
              ? const Color(0xffff9b6d)
              : const Color(0xffaf300b),
        );
    return ThemeData(
      useMaterial3: true,
      colorScheme: colors,
      inputDecorationTheme: InputDecorationTheme(
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
        filled: true,
        fillColor: colors.surfaceContainerLow,
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(minimumSize: const Size(0, 48)),
      ),
      cardTheme: CardThemeData(
        margin: const EdgeInsets.symmetric(vertical: 5),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(19)),
      ),
    );
  }

  @override
  Widget build(BuildContext c) => MaterialApp(
    debugShowCheckedModeBanner: false,
    title: 'Dvolada Cliente · Pruebas',
    theme: theme(Brightness.light),
    darkTheme: theme(Brightness.dark),
    themeMode: mode,
    locale: const Locale('es', 'HN'),
    supportedLocales: const [Locale('es', 'HN'), Locale('es')],
    localizationsDelegates: GlobalMaterialLocalizations.delegates,
    home: HomePage(
      switchTheme: () {
        final dark =
            mode == ThemeMode.dark ||
            (mode == ThemeMode.system &&
                View.of(c).platformDispatcher.platformBrightness ==
                    Brightness.dark);
        setState(() => mode = dark ? ThemeMode.light : ThemeMode.dark);
      },
    ),
  );
}

class HomePage extends StatefulWidget {
  final VoidCallback switchTheme;
  const HomePage({super.key, required this.switchTheme});
  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  final api = ApiClient(), cart = ShopState();
  int tab = 0;
  String? warning;
  bool booting = true;
  @override
  void initState() {
    super.initState();
    restore();
  }

  Future<void> restore() async {
    try {
      await api.restore();
    } on ApiException catch (e) {
      warning = e.friendly;
    } catch (_) {
      warning = 'Por el momento no se pudo verificar la sesión.';
    } finally {
      if (mounted) setState(() => booting = false);
    }
  }

  @override
  void dispose() {
    cart.dispose();
    super.dispose();
  }

  Future<bool> login() async {
    if (api.signedIn) return true;
    final ok = await Navigator.push<bool>(
      context,
      MaterialPageRoute(builder: (_) => AccessPage(api: api)),
    );
    if (ok == true && mounted) setState(() {});
    return api.signedIn;
  }

  Future<void> account() async {
    if (!api.signedIn && !(await login())) return;
    if (!mounted) return;
    await Navigator.push(
      context,
      MaterialPageRoute<void>(
        builder: (screen) => AccountPage(
          api: api,
          onSignOut: () {
            Navigator.pop(screen);
            logout();
          },
        ),
      ),
    );
    if (mounted) setState(() {});
  }

  Future<void> logout() async {
    try {
      await api.signOut();
    } catch (_) {}
    cart.clear();
    if (mounted) setState(() => tab = 0);
  }

  Future<void> openCart() async {
    await Navigator.push(
      context,
      MaterialPageRoute<void>(
        builder: (page) => Scaffold(
          appBar: AppBar(title: const Text('Dvolada Cliente')),
          body: CartScreen(
            api: api,
            cart: cart,
            login: login,
            showOrders: () {
              Navigator.pop(page);
              if (mounted) setState(() => tab = 2);
            },
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Semantics(
          label: 'Dvolada Cliente',
          child: Image.asset('assets/dvolada.png', height: 45),
        ),
        actions: [
          IconButton(
            onPressed: widget.switchTheme,
            icon: Icon(
              Theme.of(context).brightness == Brightness.dark
                  ? Icons.light_mode_outlined
                  : Icons.dark_mode_outlined,
            ),
            tooltip: 'Cambiar tema',
          ),
          ListenableBuilder(
            listenable: cart,
            builder: (_, __) => IconButton(
              onPressed: openCart,
              tooltip: 'Abrir carrito',
              icon: Badge(
                isLabelVisible: cart.count > 0,
                label: Text('${cart.count}'),
                child: const Icon(Icons.shopping_cart_outlined),
              ),
            ),
          ),
        ],
      ),
      body: SafeArea(
        child: booting
            ? const Center(child: CircularProgressIndicator())
            : Column(
                children: [
                  if (warning != null)
                    MaterialBanner(
                      content: Text(warning!),
                      actions: [
                        TextButton(
                          onPressed: () => setState(() => warning = null),
                          child: const Text('Cerrar'),
                        ),
                      ],
                    ),
                  Expanded(
                    child: switch (tab) {
                      0 || 1 => ShopPage(
                        api: api,
                        cart: cart,
                        restaurantsOnly: tab == 1,
                      ),
                      2 =>
                        api.signedIn
                            ? OrdersPage(api: api)
                            : Center(
                                child: FilledButton(
                                  onPressed: login,
                                  child: const Text(
                                    'Ingresá para ver tus pedidos',
                                  ),
                                ),
                              ),
                      _ => ListView(
                        padding: const EdgeInsets.all(18),
                        children: [
                          Text(
                            'Más opciones',
                            style: Theme.of(context).textTheme.headlineSmall,
                          ),
                          Card(
                            child: ListTile(
                              leading: const Icon(Icons.person_outline),
                              title: Text(
                                api.signedIn
                                    ? (api.displayName.isEmpty
                                          ? 'Mi perfil'
                                          : api.displayName)
                                    : 'Ingresar a mi cuenta',
                              ),
                              trailing: const Icon(Icons.chevron_right),
                              onTap: account,
                            ),
                          ),
                          Card(
                            child: ListTile(
                              leading: const Icon(Icons.campaign_outlined),
                              title: const Text('Solicitar publicidad'),
                              trailing: const Icon(Icons.chevron_right),
                              onTap: () => Navigator.push(
                                context,
                                MaterialPageRoute<void>(
                                  builder: (_) => SpotPage(api: api),
                                ),
                              ),
                            ),
                          ),
                          if (api.signedIn)
                            Card(
                              child: ListTile(
                                leading: const Icon(Icons.logout),
                                title: const Text('Cerrar sesión'),
                                onTap: logout,
                              ),
                            ),
                          const Padding(
                            padding: EdgeInsets.all(8),
                            child: Text(
                              'Dvolada Cliente · Pruebas',
                              textAlign: TextAlign.center,
                            ),
                          ),
                        ],
                      ),
                    },
                  ),
                ],
              ),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: tab,
        onDestinationSelected: (v) => setState(() => tab = v),
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.home_outlined),
            selectedIcon: Icon(Icons.home),
            label: 'Inicio',
          ),
          NavigationDestination(
            icon: Icon(Icons.restaurant_outlined),
            label: 'Restaurantes',
          ),
          NavigationDestination(
            icon: Icon(Icons.receipt_long_outlined),
            label: 'Pedidos',
          ),
          NavigationDestination(icon: Icon(Icons.more_horiz), label: 'Más'),
        ],
      ),
    );
  }
}
