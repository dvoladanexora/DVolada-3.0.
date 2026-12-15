package hn.nexora.dvolada.mobile;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.annotation.Keep;
import com.onesignal.notifications.INotificationReceivedEvent;
import com.onesignal.notifications.INotificationServiceExtension;
import org.json.JSONObject;

/** Handles only real order alerts on the three QA APK flavors. Never posts a second alert. */
@Keep
public final class OrderChirpExtension implements INotificationServiceExtension {
 private static final String LEGACY = "dvolada-orders-v1";
 private static final String CHIRP = "dvolada-orders-bip-bip-v2";

 static boolean matchesRole(String role, String kind) {
  switch (role) {
   case "restaurant": return kind.equals("order_created");
   case "courier": return kind.equals("courier_assigned");
   case "customer":
    switch (kind) {
     case "order_accepted": case "order_preparing": case "order_ready":
     case "order_collected": case "order_on_the_way": case "order_arrived":
     case "order_delivered": case "order_cancelled": return true;
     default: return false;
    }
   default: return false;
  }
 }

 @Override public void onNotificationReceived(INotificationReceivedEvent event) {
  if (event.getRestoring()) return;
  JSONObject data = event.getNotification().getAdditionalData();
  if (data == null || !matchesRole(BuildConfig.ROLE, data.optString("type"))) return;
  Context context = event.getContext();
  // Symbolic name remains stable across upgrades even if numeric resource IDs change.
  Uri sound = Uri.parse("android.resource://" + context.getPackageName() + "/raw/dvolada_bip_bip");
  if (Build.VERSION.SDK_INT < 26) {
   event.getNotification().setExtender(builder -> builder.setDefaults(Notification.DEFAULT_VIBRATE).setSound(sound));
   return;
  }
  NotificationManager manager = context.getSystemService(NotificationManager.class);
  if (manager == null || !manager.areNotificationsEnabled()) return;
  NotificationChannel old = manager.getNotificationChannel(LEGACY);
  // Never bypass mute/block, importance, vibration, or customized sounds on the old channel.
  if (old == null || old.getImportance() != NotificationManager.IMPORTANCE_HIGH
      || !Settings.System.DEFAULT_NOTIFICATION_URI.equals(old.getSound()) || !old.shouldVibrate()
      || (Build.VERSION.SDK_INT >= 29 && old.hasUserSetImportance())
      || (Build.VERSION.SDK_INT >= 30 && old.hasUserSetSound())) return;
  if (manager.getNotificationChannel(CHIRP) == null) {
   NotificationChannel channel = new NotificationChannel(CHIRP, "Pedidos · Bip bip", old.getImportance());
   channel.setDescription("Avisos de pedidos con el sonido original de Dvolada.");
   channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
   channel.enableVibration(true);
   channel.setSound(sound, new AudioAttributes.Builder()
       .setUsage(AudioAttributes.USAGE_NOTIFICATION)
       .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
   manager.createNotificationChannel(channel);
  }
  event.getNotification().setExtender(builder -> builder.setChannelId(CHIRP));
 }
}
