import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'dart:async';
import 'package:flutter/rendering.dart';
import 'core/design.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'core/access_page.dart';
import 'core/api.dart';
import 'core/push.dart';
import 'core/failure_report.dart';
import 'core/spot_page.dart';
import 'account/account_page.dart';
import 'orders/orders_page.dart';
import 'shop/shop_page.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  unawaited(SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge));
  runApp(const DvoladaApp());
}

class DvoladaApp extends StatefulWidget {
  const DvoladaApp({super.key});
  @override
  State<DvoladaApp> createState() => _DvoladaAppState();
}

class _DvoladaAppState extends State<DvoladaApp> {
  ThemeMode mode = ThemeMode.system;
  bool themeChosen = false;
  @override
  void initState() {
    super.initState();
    ThemePreference.read().then((saved) {
      if (mounted && !themeChosen) setState(() => mode = saved);
    });
  }
  void chooseTheme(ThemeMode value) {
    themeChosen = true;
    setState(() => mode = value);
    unawaited(ThemePreference.write(value));
  }

  @override
  Widget build(BuildContext c) => MaterialApp(
    debugShowCheckedModeBanner: false,
    title: 'Dvolada Cliente · Pruebas',
    theme: dvoladaTheme(Brightness.light),
    darkTheme: dvoladaTheme(Brightness.dark),
    builder: dvoladaSystemChrome,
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
        chooseTheme(dark ? ThemeMode.light : ThemeMode.dark);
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

class _HomePageState extends State<HomePage> with WidgetsBindingObserver {
  final api = ApiClient(), cart = ShopState();
  late final push = NativePush(api);
  bool showPushPrompt = false;
  int tab = 0;
  bool navigationVisible = true;
  bool onUserScroll(UserScrollNotification notification) {
    if (tab == 3 || keepNavigationVisible(context) || notification.depth != 0 || notification.metrics.axis != Axis.vertical ||
        notification.direction == ScrollDirection.idle) return false;
    final show = notification.direction == ScrollDirection.forward ||
        notification.metrics.maxScrollExtent <= 0 ||
        notification.metrics.pixels <= notification.metrics.minScrollExtent;
    if (show != navigationVisible && mounted) {
      setState(() => navigationVisible = show);
    }
    return false;
  }
  String? warning;
  bool booting = true;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    restore();
  }

  Future<void> restore() async {
    try {
      warning = null;
      if (await api.restore()) { await setupPush(); } else { await push.disable(); }
    } on ApiException catch (e) {
      warning = e.friendly;
    } catch (_) {
      warning = 'Por el momento no se pudo verificar la sesión.';
    } finally {
      if (mounted) setState(() => booting = false);
    }
  }

  Future<void> setupPush() async {
    if (!mounted || !api.signedIn) return;
    final show = await push.claimPrompt();
    await push.refresh();
    if (mounted && api.signedIn && show && !push.allowed) setState(() => showPushPrompt = true);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && api.signedIn) push.refresh();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    push.dispose();
    cart.dispose();
    super.dispose();
  }

  Future<bool> login() async {
    if (api.signedIn) return true;
    final ok = await Navigator.push<bool>(
      context,
      MaterialPageRoute(builder: (_) => AccessPage(api: api)),
    );
    if (ok == true && mounted) { setState(() { warning = null; }); setupPush(); }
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
    await push.disable();
    try {
      await api.signOut();
    } catch (_) {}
    cart.clear();
    if (mounted) setState(() { tab = 0; navigationVisible = true; showPushPrompt = false; });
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
              if (mounted) setState(() { tab = 2; navigationVisible = true; });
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
      body: NotificationListener<UserScrollNotification>(
        onNotification: onUserScroll,
        child: SafeArea(
        child: Center(child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 1120),
        child: booting
            ? const Center(child: CircularProgressIndicator())
            : Column(
                children: [
                  if (warning != null)
                    MaterialBanner(
                      content: Text(warning!),
                      actions: [
                        TextButton(
                          onPressed: () { if (!booting) {setState(() { booting = true; warning = null; }); unawaited(restore());} },
                          child: const Text('Reintentar'),
                        ),
                      ],
                    ),
                  if (tab == 0 && api.signedIn && showPushPrompt)
                    MaterialBanner(
                      content: const Text('Activá las notificaciones para recibir avisos de tus pedidos.'),
                      actions: [
                        TextButton(onPressed: () => setState(() => showPushPrompt = false), child: const Text('Ahora no')),
                        FilledButton(onPressed: () {setState(() => showPushPrompt = false); push.enable();},child: const Text('Activar')),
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
                            Card(child: ListTile(leading: const Icon(Icons.notifications_outlined), title: const Text('Notificaciones'), trailing: const Icon(Icons.chevron_right), onTap: () => showPushSettings(context, push))),
                          if (api.signedIn)
                            Card(child: ListTile(leading: const Icon(Icons.bug_report_outlined), title: const Text('Reportar fallo'), trailing: const Icon(Icons.chevron_right), onTap: () => showFailureReport(context, api, 'customer'))),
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
      )))),
      bottomNavigationBar: AnimatedSize(
        duration: MediaQuery.disableAnimationsOf(context) ? Duration.zero : const Duration(milliseconds: 180),
        alignment: Alignment.bottomCenter,
        child: navigationVisible || tab == 3 || keepNavigationVisible(context)
          ? NavigationBar(
        selectedIndex: tab,
        labelBehavior: MediaQuery.sizeOf(context).width < 360 || MediaQuery.textScalerOf(context).scale(14) > 18 ? NavigationDestinationLabelBehavior.onlyShowSelected : NavigationDestinationLabelBehavior.alwaysShow,
        onDestinationSelected: (v) => setState(() { tab = v; navigationVisible = true; }),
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
      ) : const SizedBox.shrink(),
      ),
    );
  }
}
