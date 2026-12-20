import 'dart:async';

import 'package:flutter/material.dart';

import '../core/api.dart';
import 'order_models.dart';

String orderError(Object error, String fallback) {
  if (error is ApiException) {
    return switch (error.code) {
      'SESSION_REQUIRED' ||
      'SESSION_INVALID' => 'Tu sesión venció. Volvé a iniciar sesión.',
      'ROLE_FORBIDDEN' ||
      'ORIGIN_FORBIDDEN' => 'No tenés acceso a esta función.',
      'ORDER_NOT_FOUND' ||
      'CONVERSATION_NOT_FOUND' => 'Este pedido o chat ya no está disponible.',
      'ORDER_CHANGED' || 'CANNOT_CANCEL' =>
        'El pedido cambió. Actualizalo para ver su nuevo estado.',
      'CLAIM_EXISTS' =>
        'Ya hay un reclamo para este pedido. Actualizá para consultarlo.',
      'RATING_ALREADY_CLOSED' =>
        'Ya hay una valoración registrada para este pedido.',
      'RATING_NOT_AVAILABLE' => 'Esta valoración ya no está disponible.',
      'MESSAGE_NOT_ACCEPTED' =>
        'No se aceptó el mensaje. Actualizá el chat para revisar su estado.',
      'RATE_LIMITED' ||
      'TOO_MANY_REQUESTS' => 'Esperá un momento e intentá de nuevo.',
      _ => fallback,
    };
  }
  return fallback;
}

class OrderNotice extends StatelessWidget {
  const OrderNotice({super.key, required this.text, this.onRetry});
  final String text;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) => Card(
    color: Theme.of(context).colorScheme.errorContainer,
    child: Padding(
      padding: const EdgeInsets.fromLTRB(14, 8, 8, 8),
      child: Row(
        children: [
          Expanded(child: Semantics(liveRegion: true, child: Text(text))),
          if (onRetry != null)
            TextButton(onPressed: onRetry, child: const Text('Reintentar')),
        ],
      ),
    ),
  );
}

class OrderPinDialog extends StatefulWidget {
  const OrderPinDialog({super.key, required this.api, required this.path});
  final ApiClient api;
  final String path;

  @override
  State<OrderPinDialog> createState() => _OrderPinDialogState();
}

class _OrderPinDialogState extends State<OrderPinDialog>
    with WidgetsBindingObserver {
  String? _pin, _error;
  bool _loading = false, _hidden = false;
  int _generation = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed && mounted) {
      _generation++;
      setState(() {
        _pin = null;
        _loading = false;
        _hidden = true;
      });
    }
  }

  Future<void> _load() async {
    if (_loading) return;
    final generation = ++_generation;
    setState(() {
      _loading = true;
      _error = null;
      _hidden = false;
    });
    try {
      final response = await widget.api.get(widget.path);
      if (!mounted || generation != _generation) return;
      final pin = response['deliveryPin'];
      setState(
        () => _pin = pin is String && RegExp(r'^\d{3,8}$').hasMatch(pin)
            ? pin
            : null,
      );
    } catch (error) {
      if (mounted && generation == _generation)
        setState(() => _error = orderError(error, 'No se pudo cargar el PIN.'));
    } finally {
      if (mounted && generation == _generation)
        setState(() => _loading = false);
    }
  }

  @override
  void dispose() {
    _pin = null;
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('PIN de entrega'),
    content: _loading
        ? const LinearProgressIndicator()
        : Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (_pin != null)
                Text(_pin!, style: Theme.of(context).textTheme.displaySmall),
              Text(
                _error ??
                    (_hidden
                        ? 'El PIN se ocultó cuando saliste de la app.'
                        : _pin == null
                        ? 'No hay un PIN activo para este pedido.'
                        : 'Mostralo solo al repartidor cuando ya recibiste tu pedido.'),
              ),
            ],
          ),
    actions: [
      if (!_loading && (_error != null || _hidden))
        TextButton(onPressed: _load, child: const Text('Volver a ver')),
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cerrar'),
      ),
    ],
  );
}

class OrderChatPage extends StatefulWidget {
  const OrderChatPage({
    super.key,
    required this.api,
    required this.id,
    required this.channel,
  });
  final ApiClient api;
  final String id, channel;

  @override
  State<OrderChatPage> createState() => _OrderChatPageState();
}

class _OrderChatPageState extends State<OrderChatPage>
    with WidgetsBindingObserver {
  final _text = TextEditingController();
  List<Map<String, dynamic>>? _messages;
  String? _error, _sentPayload, _sendKey;
  bool _loading = false, _sending = false, _active = true, _writable = false;
  Timer? _timer;
  String get _path =>
      '/api/v1/orders/${Uri.encodeComponent(widget.id)}/chat/${widget.channel}';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load();
    _timer = Timer.periodic(const Duration(seconds: 12), (_) {
      if (!mounted ||
          !_active ||
          _messages == null ||
          !_writable ||
          ModalRoute.of(context)?.isCurrent != true)
        return;
      unawaited(_load());
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _active = state == AppLifecycleState.resumed;
    if (_active && mounted && ModalRoute.of(context)?.isCurrent == true)
      unawaited(_load());
  }

  void _apply(Map<String, dynamic> result) {
    if (result['messages'] is! List) throw const FormatException();
    if (mounted)
      setState(() {
        _messages = objectList(result['messages']);
        _writable = result['writable'] == true;
        _error = null;
      });
  }

  Future<void> _load() async {
    if (_loading || _sending) return;
    setState(() => _loading = true);
    try {
      _apply(await widget.api.get(_path));
    } catch (error) {
      if (mounted)
        setState(() {
          _error = orderError(error, 'No se pudo cargar el chat.');
          if (error is ApiException &&
              (error.status == 403 || error.status == 404)) {
            _messages = null;
            _writable = false;
          }
        });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _send() async {
    final message = _text.text.trim();
    if (_loading ||
        _sending ||
        !_writable ||
        message.isEmpty ||
        message.length > 600)
      return;
    if (_sentPayload != message) {
      _sentPayload = message;
      _sendKey = orderRequestId();
    }
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      _apply(
        await widget.api.post(
          _path,
          body: {'message': message},
          idempotencyKey: _sendKey,
        ),
      );
      if (!mounted) return;
      _sentPayload = null;
      _sendKey = null;
      _text.clear();
    } catch (error) {
      if (mounted)
        setState(
          () => _error = orderError(
            error,
            'No se confirmó el envío. Podés reintentar el mismo mensaje.',
          ),
        );
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _text.dispose();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(
        widget.channel == 'courier'
            ? 'Chat con repartidor'
            : 'Chat con restaurante',
      ),
      actions: [
        IconButton(
          onPressed: _loading || _sending ? null : _load,
          tooltip: 'Actualizar chat',
          icon: const Icon(Icons.refresh),
        ),
      ],
    ),
    body: SafeArea(
      child: Column(
        children: [
          if (_loading && _messages == null) const LinearProgressIndicator(),
          if (_error != null) OrderNotice(text: _error!, onRetry: _load),
          Expanded(
            child: ListView(
              reverse: true,
              padding: const EdgeInsets.all(16),
              children: [
                for (final value
                    in (_messages ?? const <Map<String, dynamic>>[]).reversed)
                  Align(
                    alignment: value['mine'] == true || value['mine'] == 1
                        ? Alignment.centerRight
                        : Alignment.centerLeft,
                    child: Card(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 10,
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(stringField(value, 'body')),
                            Text(
                              hondurasTime(intField(value, 'created_at')),
                              style: Theme.of(context).textTheme.labelSmall,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                if (_messages?.isEmpty == true)
                  const Center(child: Text('No hay mensajes en este chat.')),
              ],
            ),
          ),
          if (_messages != null && !_writable)
            const Padding(
              padding: EdgeInsets.all(14),
              child: Text('El chat ya no recibe nuevos mensajes.'),
            ),
          if (_writable)
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 4, 12, 12),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _text,
                      maxLength: 600,
                      maxLines: 3,
                      minLines: 1,
                      enabled: !_sending,
                      decoration: const InputDecoration(
                        labelText: 'Escribí un mensaje',
                        counterText: '',
                      ),
                    ),
                  ),
                  IconButton.filled(
                    onPressed: _loading || _sending ? null : _send,
                    tooltip: 'Enviar mensaje',
                    icon: const Icon(Icons.send),
                  ),
                ],
              ),
            ),
        ],
      ),
    ),
  );
}

class OrderClaimPage extends StatefulWidget {
  const OrderClaimPage({super.key, required this.api, required this.id});
  final ApiClient api;
  final String id;

  @override
  State<OrderClaimPage> createState() => _OrderClaimPageState();
}

class _OrderClaimPageState extends State<OrderClaimPage> {
  final _message = TextEditingController();
  bool _busy = false, _loaded = false;
  Map<String, dynamic>? _claim;
  String _category = 'pedido';
  String? _error;
  String get _path => '/api/v1/orders/${Uri.encodeComponent(widget.id)}/claim';

  @override
  void initState() {
    super.initState();
    _read();
  }

  Future<void> _read() async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final result = await widget.api.get(_path);
      if (!result.containsKey('claim')) throw const FormatException();
      if (mounted)
        setState(() {
          _claim = objectMap(result['claim']);
          _loaded = true;
        });
    } catch (error) {
      if (mounted)
        setState(
          () => _error = orderError(error, 'No se pudo consultar el reclamo.'),
        );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _send() async {
    final text = _message.text.trim();
    if (_busy || !_loaded || _claim != null) return;
    if (text.length < 8 || text.length > 800) {
      setState(
        () => _error = 'Describí el problema con al menos 8 caracteres.',
      );
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final result = await widget.api.post(
        _path,
        body: {'category': _category, 'message': text},
      );
      final confirmed = objectMap(result['claim']);
      if (confirmed == null) throw const FormatException();
      if (mounted)
        setState(() {
          _claim = confirmed;
          _message.clear();
        });
    } catch (error) {
      if (mounted)
        setState(
          () => _error = orderError(
            error,
            'No se confirmó el reclamo. Actualizá para verificar si llegó.',
          ),
        );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    _message.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final claim = _claim;
    const status = {
      'open': 'Recibido',
      'review': 'En revisión',
      'resolved': 'Resuelto',
    };
    return Scaffold(
      appBar: AppBar(
        title: const Text('Reclamo del pedido'),
        actions: [
          IconButton(
            onPressed: _busy ? null : _read,
            tooltip: 'Actualizar reclamo',
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_busy) const LinearProgressIndicator(),
          if (_error != null)
            OrderNotice(text: _error!, onRetry: _loaded ? null : _read),
          if (claim != null) ...[
            Text(
              status[claim['status']] ?? 'Estado no disponible',
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            const SizedBox(height: 8),
            Text(stringField(claim, 'body')),
            if (stringField(claim, 'resolution').isNotEmpty) ...[
              const SizedBox(height: 12),
              const Text('Respuesta de Dvolada'),
              Text(stringField(claim, 'resolution')),
            ],
          ] else if (_loaded) ...[
            DropdownButtonFormField<String>(
              initialValue: _category,
              decoration: const InputDecoration(labelText: 'Motivo'),
              items: const [
                DropdownMenuItem(value: 'pedido', child: Text('Pedido')),
                DropdownMenuItem(value: 'entrega', child: Text('Entrega')),
                DropdownMenuItem(value: 'otro', child: Text('Otro')),
              ],
              onChanged: _busy
                  ? null
                  : (value) {
                      if (value != null) setState(() => _category = value);
                    },
            ),
            TextField(
              controller: _message,
              enabled: !_busy,
              maxLength: 800,
              maxLines: 4,
              decoration: const InputDecoration(labelText: 'Contanos qué pasó'),
            ),
            FilledButton(
              onPressed: _busy ? null : _send,
              child: const Text('Enviar reclamo'),
            ),
          ],
        ],
      ),
    );
  }
}

class OrderRatingDialog extends StatefulWidget {
  const OrderRatingDialog({
    super.key,
    required this.api,
    required this.id,
    required this.target,
  });
  final ApiClient api;
  final String id, target;
  @override
  State<OrderRatingDialog> createState() => _OrderRatingDialogState();
}

class _OrderRatingDialogState extends State<OrderRatingDialog> {
  final _note = TextEditingController();
  int _stars = 0;
  bool _sending = false;
  String? _error;

  Future<void> _send() async {
    if (_stars < 1 || _stars > 5 || _sending) return;
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      final result = await widget.api.post(
        '/api/v1/customer/visible-rating/${widget.target}/${Uri.encodeComponent(widget.id)}',
        body: {
          'action': 'rate',
          'stars': _stars,
          if (_note.text.trim().isNotEmpty) 'note': _note.text.trim(),
        },
      );
      if (result['saved'] != true) throw const FormatException();
      if (mounted) Navigator.of(context).pop(true);
    } catch (error) {
      if (mounted)
        setState(
          () => _error = orderError(error, 'No se confirmó la valoración.'),
        );
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(
      widget.target == 'courier'
          ? 'Calificá al repartidor'
          : 'Calificá al restaurante',
    ),
    content: SingleChildScrollView(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Text(
            'Las estrellas cuentan para la calificación pública. El comentario es privado y lo ve quien recibe la reseña.',
          ),
          Wrap(
            children: [
              for (int i = 1; i <= 5; i++)
                IconButton(
                  tooltip: i == 1 ? '1 estrella' : '$i estrellas',
                  onPressed: _sending ? null : () => setState(() => _stars = i),
                  icon: Icon(i <= _stars ? Icons.star : Icons.star_border),
                ),
            ],
          ),
          TextField(
            controller: _note,
            maxLength: 300,
            maxLines: 3,
            enabled: !_sending,
            decoration: const InputDecoration(
              labelText: 'Comentario privado (opcional)',
            ),
          ),
          if (_error != null) OrderNotice(text: _error!),
        ],
      ),
    ),
    actions: [
      TextButton(
        onPressed: _sending ? null : () => Navigator.pop(context),
        child: const Text('Cerrar'),
      ),
      FilledButton(
        onPressed: _sending || _stars == 0 ? null : _send,
        child: const Text('Enviar valoración'),
      ),
    ],
  );
}
