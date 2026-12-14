package hn.nexora.dvolada.mobile;
import android.app.Application;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.media.AudioAttributes;
import android.os.Build;
import android.provider.Settings;
import android.content.Intent;
import com.onesignal.OneSignal;
public final class PushApplication extends Application {
 @Override public void onCreate(){
  super.onCreate();
  if(Build.VERSION.SDK_INT>=26){
   NotificationChannel channel=new NotificationChannel("dvolada-orders-v1","Pedidos",NotificationManager.IMPORTANCE_HIGH);
   channel.setDescription("Avisos de pedidos de Dvolada.");
   channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
   channel.setSound(Settings.System.DEFAULT_NOTIFICATION_URI,new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
   channel.enableVibration(true);
   getSystemService(NotificationManager.class).createNotificationChannel(channel);
  }
  OneSignal.setConsentRequired(true);
  OneSignal.initWithContext(this,BuildConfig.ONESIGNAL_APP_ID);
  OneSignal.getNotifications().addClickListener(event->{
   // Never honor notification URLs or cross-role paths. The authenticated app
   // loads its own entry and obtains the current order state from the server.
   startActivity(new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP));
  });
 }
}
