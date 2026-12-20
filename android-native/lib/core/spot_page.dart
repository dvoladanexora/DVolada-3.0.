import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'api.dart';

class SpotPage extends StatefulWidget {
  final ApiClient api;
  const SpotPage({super.key, required this.api});
  @override
  State<SpotPage> createState() => _SpotPageState();
}

class _SpotPageState extends State<SpotPage> {
  final name = TextEditingController(),
      business = TextEditingController(),
      phone = TextEditingController(),
      city = TextEditingController(),
      note = TextEditingController();
  final form = GlobalKey<FormState>();
  bool consent = false, busy = false, received = false;
  String placement = 'advice', status = '';
  String? requestId, requestIntent;
  @override
  void dispose() {
    for (final controller in [name, business, phone, city, note]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> send() async {
    if (busy ||
        received ||
        !consent ||
        !(form.currentState?.validate() ?? false))
      return;
    final body = {
      'name': name.text.trim(),
      'business': business.text.trim(),
      'phone': '+504${phone.text.trim()}',
      'city': city.text.trim(),
      'placement': placement,
      'note': note.text.trim(),
      'consent': true,
    };
    final fingerprint = body.toString();
    if (requestIntent != fingerprint) {
      requestIntent = fingerprint;
      requestId = uuid();
    }
    setState(() {
      busy = true;
      status = '';
    });
    try {
      final result = await widget.api.post(
        '/api/v1/spot-requests',
        body: {...body, 'requestId': requestId},
      );
      if (result['received'] != true)
        throw const ApiException(503, 'RESPUESTA_INVALIDA');
      if (mounted)
        setState(() {
          received = true;
          status = result['replayed'] == true
              ? 'Ya recibimos una solicitud igual. Te contactaremos al WhatsApp que dejaste.'
              : 'Solicitud recibida. Nuestro equipo la revisará y te contactará al WhatsApp que dejaste.';
        });
    } on ApiException catch (e) {
      if (mounted) setState(() => status = e.friendly);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Solicitar publicidad')),
    body: SafeArea(
      child: Form(
        key: form,
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            const Text(
              'Dejá tus datos y te contactaremos para coordinar. Enviar no reserva un espacio ni genera un cobro.',
            ),
            TextFormField(
              controller: name,
              enabled: !busy && !received,
              maxLength: 80,
              decoration: const InputDecoration(labelText: 'Tu nombre'),
              validator: (v) =>
                  (v?.trim().length ?? 0) < 2 ? 'Ingresá tu nombre.' : null,
            ),
            TextFormField(
              controller: business,
              enabled: !busy && !received,
              maxLength: 100,
              decoration: const InputDecoration(
                labelText: 'Nombre del negocio',
              ),
              validator: (v) =>
                  (v?.trim().length ?? 0) < 2 ? 'Ingresá el negocio.' : null,
            ),
            TextFormField(
              controller: phone,
              enabled: !busy && !received,
              maxLength: 8,
              keyboardType: TextInputType.phone,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              decoration: const InputDecoration(
                labelText: 'WhatsApp',
                prefixText: '+504 ',
              ),
              validator: (v) => v?.length != 8 ? 'Ingresá ocho dígitos.' : null,
            ),
            TextFormField(
              controller: city,
              enabled: !busy && !received,
              maxLength: 90,
              decoration: const InputDecoration(
                labelText: 'Ciudad o municipio',
              ),
            ),
            DropdownButtonFormField<String>(
              initialValue: 'advice',
              decoration: const InputDecoration(
                labelText: 'Tipo de publicidad',
              ),
              items: const [
                DropdownMenuItem(
                  value: 'advice',
                  child: Text('Necesito asesoría'),
                ),
                DropdownMenuItem(value: 'carousel', child: Text('Carrusel')),
                DropdownMenuItem(
                  value: 'compact',
                  child: Text('Anuncio compacto'),
                ),
                DropdownMenuItem(
                  value: 'all',
                  child: Text('Todos los espacios'),
                ),
              ],
              onChanged: busy || received
                  ? null
                  : (v) => setState(() => placement = v ?? 'advice'),
            ),
            TextFormField(
              controller: note,
              enabled: !busy && !received,
              maxLength: 500,
              maxLines: 3,
              decoration: const InputDecoration(
                labelText: 'Mensaje (opcional)',
              ),
            ),
            CheckboxListTile(
              value: consent,
              onChanged: busy || received
                  ? null
                  : (v) => setState(() => consent = v == true),
              title: const Text(
                'Acepto compartir estos datos para que Dvolada responda mi solicitud.',
              ),
            ),
            if (status.isNotEmpty)
              Padding(
                padding: const EdgeInsets.all(8),
                child: Semantics(liveRegion: true, child: Text(status)),
              ),
            if (!received)
              FilledButton(
                onPressed: busy || !consent ? null : send,
                child: Text(busy ? 'Enviando…' : 'Enviar solicitud'),
              ),
            if (received)
              FilledButton(
                onPressed: () => Navigator.pop(context),
                child: const Text('Volver'),
              ),
          ],
        ),
      ),
    ),
  );
}
