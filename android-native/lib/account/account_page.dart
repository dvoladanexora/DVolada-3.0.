import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:image_picker/image_picker.dart';

import '../core/api.dart';
import 'account_repository.dart';

class AccountPage extends StatefulWidget {
  const AccountPage({super.key, required this.api, required this.onSignOut});

  final ApiClient api;
  final VoidCallback onSignOut;

  @override
  State<AccountPage> createState() => _AccountPageState();
}

class _AccountPageState extends State<AccountPage> {
  late AccountRepository _repo;
  String _owner = '';
  CustomerProfile? _profile;
  Uint8List? _photo;
  List<SavedDestination>? _destinations;
  OrderNoticePreferences? _notices;
  CustomerReputation? _reputation;
  String? _profileError, _destinationError, _noticesError;
  bool _loading = false, _changingNotices = false, _mutating = false;
  int _generation = 0;

  @override
  void initState() {
    super.initState();
    _reset();
  }

  @override
  void didUpdateWidget(covariant AccountPage oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.api.userId != _owner || oldWidget.api != widget.api) _reset();
  }

  void _reset() {
    _generation++;
    _owner = widget.api.userId;
    _repo = AccountRepository(widget.api);
    _profile = null;
    _photo = null;
    _destinations = null;
    _notices = null;
    _reputation = null;
    _profileError = _destinationError = _noticesError = null;
    _mutating = _changingNotices = false;
    if (_owner.isNotEmpty) _refresh();
  }

  bool _current(int generation) =>
      mounted && generation == _generation && widget.api.userId == _owner;

  Future<void> _refresh() async {
    final generation = ++_generation;
    if (_owner.isEmpty) return;
    setState(() {
      _loading = true;
      _profileError = _destinationError = _noticesError = null;
    });
    final repo = _repo;
    await Future.wait([
      repo
          .profile()
          .then((value) {
            if (_current(generation)) setState(() => _profile = value);
          })
          .catchError((Object error) {
            if (_current(generation)) {
              setState(() => _profileError = 'No se pudo cargar el perfil.');
            }
          }),
      repo
          .destinations()
          .then((value) {
            if (_current(generation)) setState(() => _destinations = value);
          })
          .catchError((Object error) {
            if (_current(generation)) {
              setState(
                () => _destinationError =
                    'No se pudieron cargar tus direcciones.',
              );
            }
          }),
      repo
          .orderNotices()
          .then((value) {
            if (_current(generation)) setState(() => _notices = value);
          })
          .catchError((Object error) {
            if (_current(generation)) {
              setState(
                () =>
                    _noticesError = error is ApiException && error.status == 404
                    ? 'Este servidor aún no permite cambiar los avisos.'
                    : 'No se pudieron cargar los avisos.',
              );
            }
          }),
      repo
          .reputation()
          .then((value) {
            if (_current(generation)) setState(() => _reputation = value);
          })
          .catchError((Object _) {}),
      repo
          .photo()
          .then((value) {
            if (_current(generation)) setState(() => _photo = value);
          })
          .catchError((Object _) {}),
    ]);
    if (_current(generation)) setState(() => _loading = false);
  }

  void _message(String text) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  Future<void> _rename() async {
    final generation = _generation;
    final name = await showDialog<String>(
      context: context,
      builder: (context) => _NameDialog(initial: _profile?.displayName ?? ''),
    );
    if (name == null || name == _profile?.displayName || !_current(generation))
      return;
    await _mutate(
      generation,
      () async {
        final result = await _repo.rename(name);
        if (_current(generation)) setState(() => _profile = result);
      },
      'Nombre actualizado.',
      'No se pudo guardar el nombre.',
    );
  }

  Future<void> _choosePhoto() async {
    final generation = _generation;
    await _mutate(
      generation,
      () async {
        final image = await ImagePicker().pickImage(
          source: ImageSource.gallery,
          maxWidth: 320,
          maxHeight: 320,
          imageQuality: 70,
        );
        if (image == null || !_current(generation)) return false;
        if (await image.length() > 125 * 1024) {
          throw const FormatException(
            'La foto es demasiado grande. Elegí una más ligera.',
          );
        }
        final bytes = await image.readAsBytes();
        if (!_current(generation)) return false;
        await _repo.savePhoto(bytes);
        if (_current(generation)) setState(() => _photo = bytes);
        return true;
      },
      'Foto guardada solo en este dispositivo.',
      'No se pudo guardar la foto.',
    );
  }

  Future<void> _removePhoto() async {
    final generation = _generation;
    await _mutate(
      generation,
      () async {
        await _repo.savePhoto(null);
        if (_current(generation)) setState(() => _photo = null);
      },
      'Foto quitada de este dispositivo.',
      'No se pudo quitar la foto.',
    );
  }

  Future<void> _mutate(
    int generation,
    Future<dynamic> Function() run,
    String success,
    String failure,
  ) async {
    if (_mutating || !_current(generation)) return;
    setState(() => _mutating = true);
    try {
      final result = await run();
      if (result != false && _current(generation)) _message(success);
    } catch (error) {
      if (_current(generation)) {
        _message(error is FormatException ? error.message : failure);
      }
    } finally {
      if (_current(generation)) setState(() => _mutating = false);
    }
  }

  Future<void> _editAddress([SavedDestination? original]) async {
    final generation = _generation;
    final draft = await showDialog<_AddressDraft>(
      context: context,
      barrierDismissible: false,
      builder: (context) => _AddressDialog(original: original),
    );
    if (draft == null || !_current(generation)) return;
    if (original == null &&
        (_destinations ?? []).any(
          (address) => address.label.toLowerCase() == draft.label.toLowerCase(),
        )) {
      final replace = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Nombre ya guardado'),
          content: Text(
            '¿Querés reemplazar el punto guardado como «${draft.label}»?',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Cancelar'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Reemplazar'),
            ),
          ],
        ),
      );
      if (replace != true || !_current(generation)) return;
    }
    await _mutate(
      generation,
      () async {
        final actual = await _repo.saveDestination(
          label: draft.label,
          reference: draft.reference,
          latitude: draft.latitude,
          longitude: draft.longitude,
        );
        if (!_current(generation)) return;
        setState(() {
          final others = (_destinations ?? []).where((d) => d.id != actual.id);
          _destinations = [...others, actual]
            ..sort(
              (a, b) => a.label.toLowerCase().compareTo(b.label.toLowerCase()),
            );
        });
      },
      'Dirección guardada.',
      'No se pudo guardar. Revisá la conexión o el límite de 12 direcciones.',
    );
  }

  Future<void> _deleteAddress(SavedDestination address) async {
    final generation = _generation;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('¿Eliminar dirección?'),
        content: Text(
          'Se quitará «${address.label}» de esta cuenta. No cambia pedidos anteriores.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancelar'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Eliminar'),
          ),
        ],
      ),
    );
    if (confirmed != true || !_current(generation)) return;
    await _mutate(
      generation,
      () async {
        await _repo.removeDestination(address);
        if (_current(generation)) {
          setState(() {
            _destinations = _destinations
                ?.where((other) => other.id != address.id)
                .toList();
          });
        }
      },
      'Dirección eliminada.',
      'No se pudo eliminar esta dirección.',
    );
  }

  Future<void> _setNotice(String key, bool enabled) async {
    if (_changingNotices) return;
    final generation = _generation;
    setState(() => _changingNotices = true);
    try {
      final result = await _repo.setOrderNotice(key, enabled);
      if (_current(generation)) setState(() => _notices = result);
    } catch (_) {
      if (_current(generation))
        _message('No se confirmó el cambio. Volvé a intentar.');
    } finally {
      if (_current(generation)) setState(() => _changingNotices = false);
    }
  }

  Widget _section(IconData icon, String label, List<Widget> children) => Card(
    child: ExpansionTile(
      leading: Icon(icon),
      title: Text(label),
      expandedAlignment: Alignment.centerLeft,
      childrenPadding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
      children: children,
    ),
  );

  Widget _error(String? message) => message == null
      ? const SizedBox.shrink()
      : ListTile(
          leading: const Icon(Icons.info_outline),
          title: Text(message),
          trailing: TextButton(
            onPressed: _loading ? null : _refresh,
            child: const Text('Reintentar'),
          ),
        );

  @override
  Widget build(BuildContext context) {
    if (_owner.isEmpty || _owner != widget.api.userId) {
      return const Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text(
            'Iniciá sesión para administrar el perfil y tus direcciones.',
          ),
        ),
      );
    }
    final notices = _notices;
    final reputation = _reputation;
    final destinations = _destinations;
    final name = _profile?.displayName ?? 'Mi perfil';
    final busy = _loading || _mutating || _changingNotices;
    return RefreshIndicator(
      onRefresh: () async {
        if (!busy) await _refresh();
      },
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        children: [
          if (_loading) const LinearProgressIndicator(),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                children: [
                  CircleAvatar(
                    radius: 40,
                    foregroundImage: _photo == null
                        ? null
                        : MemoryImage(_photo!),
                    child: const Icon(Icons.person_outline_rounded, size: 36),
                  ),
                  const SizedBox(height: 10),
                  Text(
                    name,
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.headlineSmall,
                  ),
                  if (reputation != null && reputation.averageStars != null)
                    Text(
                      '★ ${reputation.averageStars!.toStringAsFixed(1)} de 5 · ${reputation.ratingCount}',
                    ),
                  if (_profile?.phone.isNotEmpty == true) ...[
                    const SizedBox(height: 6),
                    Text('Teléfono de la cuenta: ${_profile!.phone}'),
                  ],
                  const SizedBox(height: 12),
                  FilledButton.tonalIcon(
                    onPressed: busy || _profile == null ? null : _rename,
                    icon: const Icon(Icons.edit_outlined),
                    label: const Text('Editar nombre'),
                  ),
                  Wrap(
                    spacing: 8,
                    children: [
                      TextButton.icon(
                        onPressed: busy ? null : _choosePhoto,
                        icon: const Icon(Icons.photo_library_outlined),
                        label: const Text('Elegir foto'),
                      ),
                      if (_photo != null)
                        TextButton(
                          onPressed: busy ? null : _removePhoto,
                          child: const Text('Quitar foto'),
                        ),
                    ],
                  ),
                  const Text('La foto solo se guarda en este dispositivo.'),
                ],
              ),
            ),
          ),
          _error(_profileError),
          if (reputation != null)
            _section(Icons.star_border, 'Comentarios privados', [
              const ListTile(title: Text('Solo visibles en tu cuenta.')),
              if (reputation.comments.isEmpty)
                const ListTile(
                  title: Text('Todavía no recibiste comentarios.'),
                ),
              for (final comment in reputation.comments)
                ListTile(title: Text(comment)),
            ]),
          _section(Icons.place_outlined, 'Direcciones guardadas', [
            const ListTile(
              title: Text(
                'Solo tu cuenta puede ver la lista. La ubicación que elijas para un pedido se usa para entregarlo.',
              ),
            ),
            if (destinations?.isEmpty == true)
              const ListTile(
                title: Text('Aún no tenés direcciones guardadas.'),
              ),
            _error(_destinationError),
            for (final place in destinations ?? const <SavedDestination>[])
              ListTile(
                leading: const Icon(Icons.location_on_outlined),
                title: Text(place.label),
                subtitle: place.reference.isEmpty
                    ? null
                    : Text(
                        place.reference,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                trailing: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    IconButton(
                      tooltip: 'Editar ${place.label}',
                      onPressed: busy ? null : () => _editAddress(place),
                      icon: const Icon(Icons.edit_outlined),
                    ),
                    IconButton(
                      tooltip: 'Eliminar ${place.label}',
                      onPressed: busy ? null : () => _deleteAddress(place),
                      icon: const Icon(Icons.delete_outline),
                    ),
                  ],
                ),
              ),
            if (destinations != null && destinations.length < 12)
              OutlinedButton.icon(
                onPressed: busy ? null : () => _editAddress(),
                icon: const Icon(Icons.add_location_alt_outlined),
                label: const Text('Nueva dirección'),
              ),
            if (destinations?.length == 12)
              const ListTile(
                title: Text('Llegaste al límite de 12 direcciones.'),
              ),
          ]),
          _section(Icons.notifications_outlined, 'Sonidos y notificaciones', [
            const ListTile(
              title: Text('Avisos esenciales'),
              subtitle: Text(
                'Pedido aceptado o rechazado, pedido recogido y llegada del repartidor. No se desactivan aquí.',
              ),
            ),
            if (notices != null) ...[
              SwitchListTile(
                title: const Text('En preparación'),
                value: notices.preparing,
                onChanged: busy ? null : (v) => _setNotice('preparing', v),
              ),
              SwitchListTile(
                title: const Text('Comida lista'),
                value: notices.ready,
                onChanged: busy ? null : (v) => _setNotice('ready', v),
              ),
              SwitchListTile(
                title: const Text('Repartidor en camino'),
                value: notices.onTheWay,
                onChanged: busy ? null : (v) => _setNotice('onTheWay', v),
              ),
            ],
            _error(_noticesError),
            const ListTile(
              title: Text(
                'Estos cambios eligen los estados que se avisan. El permiso y sonido los administra Android.',
              ),
            ),
          ]),
          _section(Icons.help_outline, 'Ayuda', [
            const ListTile(
              title: Text('Problemas con un pedido'),
              subtitle: Text(
                'Abrí el pedido desde el historial para ver su estado. Nunca compartás el PIN antes de recibirlo.',
              ),
            ),
          ]),
          TextButton.icon(
            onPressed: busy ? null : widget.onSignOut,
            icon: const Icon(Icons.logout),
            label: const Text('Cerrar sesión'),
          ),
        ],
      ),
    );
  }
}

class _NameDialog extends StatefulWidget {
  const _NameDialog({required this.initial});
  final String initial;
  @override
  State<_NameDialog> createState() => _NameDialogState();
}

class _NameDialogState extends State<_NameDialog> {
  late final TextEditingController _controller;
  String? _error;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.initial);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _confirm() {
    final name = _controller.text.trim();
    if (name.length < 2 || name.length > 80) {
      setState(() => _error = 'Escribí de 2 a 80 caracteres.');
      return;
    }
    Navigator.pop(context, name);
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Editar nombre'),
    content: TextField(
      controller: _controller,
      autofocus: true,
      maxLength: 80,
      textCapitalization: TextCapitalization.words,
      decoration: InputDecoration(labelText: 'Nombre', errorText: _error),
      onSubmitted: (_) => _confirm(),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cancelar'),
      ),
      FilledButton(onPressed: _confirm, child: const Text('Guardar')),
    ],
  );
}

class _AddressDraft {
  const _AddressDraft(
    this.label,
    this.reference,
    this.latitude,
    this.longitude,
  );
  final String label, reference;
  final double latitude, longitude;
}

class _AddressDialog extends StatefulWidget {
  const _AddressDialog({this.original});
  final SavedDestination? original;
  @override
  State<_AddressDialog> createState() => _AddressDialogState();
}

class _AddressDialogState extends State<_AddressDialog> {
  late final TextEditingController _label, _reference, _latitude, _longitude;
  bool _locating = false;
  String? _hint, _error;

  @override
  void initState() {
    super.initState();
    final original = widget.original;
    _label = TextEditingController(text: original?.label);
    _reference = TextEditingController(text: original?.reference);
    _latitude = TextEditingController(
      text: original?.latitude.toStringAsFixed(6),
    );
    _longitude = TextEditingController(
      text: original?.longitude.toStringAsFixed(6),
    );
    if (original != null) _hint = 'Punto de entrega guardado';
  }

  @override
  void dispose() {
    for (final controller in [_label, _reference, _latitude, _longitude]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _locate() async {
    setState(() {
      _locating = true;
      _error = null;
    });
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        throw const FormatException(
          'Encendé la ubicación del teléfono o colocá el punto manualmente.',
        );
      }
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied)
        permission = await Geolocator.requestPermission();
      if (!mounted) return;
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        throw const FormatException(
          'La app no tiene permiso. Podés ingresar el punto manualmente.',
        );
      }
      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 18),
        ),
      );
      if (!mounted) return;
      if (!SavedDestination.validPin(position.latitude, position.longitude))
        return;
      setState(() {
        _latitude.text = position.latitude.toStringAsFixed(6);
        _longitude.text = position.longitude.toStringAsFixed(6);
        _hint = 'Ubicación marcada. Al guardar, se agrega a tu cuenta.';
      });
    } catch (error) {
      if (mounted) {
        setState(
          () => _error = error is FormatException ? error.message : 'No encontramos tu ubicación. Podés ingresar el punto manualmente.',
        );
      }
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  void _confirm() {
    final label = _label.text.trim(), reference = _reference.text.trim();
    final lat = double.tryParse(_latitude.text.trim().replaceAll(',', '.'));
    final lon = double.tryParse(_longitude.text.trim().replaceAll(',', '.'));
    if (label.isEmpty || label.length > 40 || reference.length > 300) {
      setState(() => _error = 'Revisá el nombre y la referencia.');
      return;
    }
    if (lat == null || lon == null || !SavedDestination.validPin(lat, lon)) {
      setState(() => _error = 'Usá tu ubicación o ingresá un punto válido.');
      return;
    }
    Navigator.pop(context, _AddressDraft(label, reference, lat, lon));
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    scrollable: true,
    title: Text(
      widget.original == null ? 'Nueva dirección' : 'Editar dirección',
    ),
    content: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        TextField(
          controller: _label,
          readOnly: widget.original != null,
          maxLength: 40,
          textCapitalization: TextCapitalization.words,
          decoration: const InputDecoration(
            labelText: 'Nombre (Casa, Trabajo…)',
          ),
        ),
        TextField(
          controller: _reference,
          maxLength: 300,
          maxLines: 2,
          textCapitalization: TextCapitalization.sentences,
          decoration: const InputDecoration(
            labelText: 'Referencia para llegar',
          ),
        ),
        OutlinedButton.icon(
          onPressed: _locating ? null : _locate,
          icon: const Icon(Icons.my_location),
          label: Text(_locating ? 'Buscando ubicación…' : 'Usar mi ubicación'),
        ),
        if (_hint != null) Text(_hint!),
        const Text(
          'La app consulta el GPS una sola vez. No hay seguimiento en segundo plano.',
        ),
        ExpansionTile(
          tilePadding: EdgeInsets.zero,
          title: const Text('Ingresar punto manualmente'),
          children: [
            TextField(
              controller: _latitude,
              keyboardType: const TextInputType.numberWithOptions(
                signed: true,
                decimal: true,
              ),
              decoration: const InputDecoration(labelText: 'Latitud'),
            ),
            TextField(
              controller: _longitude,
              keyboardType: const TextInputType.numberWithOptions(
                signed: true,
                decimal: true,
              ),
              decoration: const InputDecoration(labelText: 'Longitud'),
            ),
          ],
        ),
        if (_error != null)
          Text(
            _error!,
            style: TextStyle(color: Theme.of(context).colorScheme.error),
          ),
      ],
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cancelar'),
      ),
      FilledButton(
        onPressed: _locating ? null : _confirm,
        child: const Text('Guardar dirección'),
      ),
    ],
  );
}
