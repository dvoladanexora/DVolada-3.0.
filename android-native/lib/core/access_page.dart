import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'api.dart';

class AccessPage extends StatefulWidget {
  final ApiClient api;
  const AccessPage({super.key, required this.api});
  @override
  State<AccessPage> createState() => _AccessPageState();
}

class _AccessPageState extends State<AccessPage> {
  final form = GlobalKey<FormState>(),
      login = TextEditingController(),
      password = TextEditingController(),
      confirm = TextEditingController(),
      name = TextEditingController(),
      phone = TextEditingController(),
      code = TextEditingController();
  String mode = 'login', error = '';
  bool busy = false, showPassword = false;
  @override
  void dispose() {
    for (final c in [login, password, confirm, name, phone, code]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> submit() async {
    if (busy || !(form.currentState?.validate() ?? false)) return;
    setState(() {
      busy = true;
      error = '';
    });
    try {
      final recovery = await widget.api.password(mode, {
        'login': login.text.trim(),
        'password': password.text,
        if (mode == 'register') ...{
          'displayName': name.text.trim(),
          'phone': '+504${phone.text}',
        },
        if (mode == 'recover') 'code': code.text.trim(),
      });
      password.clear();
      confirm.clear();
      code.clear();
      if (!mounted) return;
      if (recovery != null) {
        await showDialog<void>(
          context: context,
          barrierDismissible: false,
          builder: (ctx) => AlertDialog(
            title: const Text('Guardá tu código de recuperación'),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  'Te permite recuperar la cuenta. No se comparte y solo se muestra ahora.',
                ),
                const SizedBox(height: 12),
                SelectableText(recovery),
              ],
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text('Ya lo guardé'),
              ),
            ],
          ),
        );
      }
      if (mounted) Navigator.pop(context, true);
    } on ApiException catch (e) {
      if (mounted) setState(() => error = e.friendly);
    } catch (_) {
      if (mounted)
        setState(() => error = 'No se pudo guardar el acceso seguro.');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Mi cuenta')),
    body: SafeArea(
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 480),
          child: ListView(
            padding: const EdgeInsets.all(20),
            children: [
              Image.asset('assets/dvolada.png', height: 84),
              const SizedBox(height: 20),
              Text(
                'Accedé para hacer y seguir tus pedidos.',
                style: Theme.of(context).textTheme.headlineSmall,
              ),
              const SizedBox(height: 16),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final entry in {
                    'login': 'Ingresar',
                    'register': 'Crear cuenta',
                    'recover': 'Recuperar',
                  }.entries)
                    ChoiceChip(
                      label: Text(entry.value),
                      selected: mode == entry.key,
                      onSelected: busy
                          ? null
                          : (_) {
                              password.clear();
                              confirm.clear();
                              code.clear();
                              setState(() {
                                mode = entry.key;
                                error = '';
                              });
                            },
                    ),
                ],
              ),
              const SizedBox(height: 18),
              Form(
                key: form,
                child: Column(
                  children: [
                    if (mode == 'register') ...[
                      TextFormField(
                        controller: name,
                        textCapitalization: TextCapitalization.words,
                        decoration: const InputDecoration(
                          labelText: 'Nombre completo',
                        ),
                        maxLength: 80,
                        validator: (v) => (v?.trim().length ?? 0) < 2
                            ? 'Ingresá tu nombre.'
                            : null,
                      ),
                      TextFormField(
                        controller: phone,
                        decoration: const InputDecoration(
                          labelText: 'Teléfono',
                          prefixText: '+504 ',
                        ),
                        maxLength: 8,
                        keyboardType: TextInputType.phone,
                        inputFormatters: [
                          FilteringTextInputFormatter.digitsOnly,
                        ],
                        validator: (v) =>
                            v?.length != 8 ? 'Ingresá ocho dígitos.' : null,
                      ),
                    ],
                    TextFormField(
                      controller: login,
                      autofillHints: const [AutofillHints.username],
                      autocorrect: false,
                      decoration: const InputDecoration(labelText: 'Usuario'),
                      maxLength: 40,
                      validator: (v) => (v?.trim().length ?? 0) < 4
                          ? 'Ingresá tu usuario.'
                          : null,
                    ),
                    if (mode == 'recover')
                      TextFormField(
                        controller: code,
                        obscureText: true,
                        autocorrect: false,
                        decoration: const InputDecoration(
                          labelText: 'Código de recuperación',
                        ),
                        validator: (v) => v?.length != 43
                            ? 'Ingresá el código completo.'
                            : null,
                      ),
                    TextFormField(
                      controller: password,
                      autofillHints: [
                        mode == 'login'
                            ? AutofillHints.password
                            : AutofillHints.newPassword,
                      ],
                      obscureText: !showPassword,
                      autocorrect: false,
                      enableSuggestions: false,
                      decoration: InputDecoration(
                        labelText: mode == 'login'
                            ? 'Contraseña'
                            : 'Nueva contraseña',
                        suffixIcon: IconButton(
                          onPressed: () =>
                              setState(() => showPassword = !showPassword),
                          tooltip: showPassword
                              ? 'Ocultar contraseña'
                              : 'Mostrar contraseña',
                          icon: Icon(
                            showPassword
                                ? Icons.visibility_off
                                : Icons.visibility,
                          ),
                        ),
                      ),
                      maxLength: 128,
                      validator: (v) => (v?.length ?? 0) < 12
                          ? 'Ingresá al menos 12 caracteres.'
                          : null,
                    ),
                    if (mode != 'login')
                      TextFormField(
                        controller: confirm,
                        obscureText: true,
                        decoration: const InputDecoration(
                          labelText: 'Confirmá la contraseña',
                        ),
                        validator: (v) => v != password.text
                            ? 'Las contraseñas no coinciden.'
                            : null,
                      ),
                  ],
                ),
              ),
              if (error.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  child: Text(error, semanticsLabel: error),
                ),
              const SizedBox(height: 10),
              FilledButton(
                onPressed: busy ? null : submit,
                child: Text(
                  busy
                      ? 'Conectando…'
                      : mode == 'recover'
                      ? 'Restablecer contraseña'
                      : mode == 'register'
                      ? 'Crear mi cuenta'
                      : 'Ingresar',
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}
