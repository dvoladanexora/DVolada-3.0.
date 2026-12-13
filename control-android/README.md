# Dvolada Control · Android 1.0.3

Activity propia con WebView, paquete hn.nexora.dvoladacontrol, código 4, certificado Nexora conservado. Logo y icono C3 del kit. La APK abre el panel HTTPS dentro de su ventana y conserva cookies propias; no abre Chrome ni Custom Tabs.

El ingreso usa un código de vinculación de un solo uso generado desde Control con una sesión Google autorizada: Mi acceso → Vincular app Android. El código vence en cinco minutos y la sesión administrativa dura ocho horas. Solo se admiten las identidades del secreto GOOGLE_ADMIN_EMAILS. No contiene credenciales ni concede permisos por sí sola. Requiere la migración 0040 y el adaptador descrito en docs/DVOLADA-ANDROID-INTEGRADO.md.

El build usa Android SDK 36, ECJ y el almacén privado externo al repositorio. La contraseña se pasa mediante DVOLADA_CONTROL_KEY_PASSWORD. Compila también android-shared y verifica firma/alineación. La instalación física y los permisos del dispositivo siguen pendientes de prueba.
