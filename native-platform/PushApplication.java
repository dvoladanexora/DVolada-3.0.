package hn.nexora.dvolada.dvolada_cliente;
import android.app.Application;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.media.AudioAttributes;
import android.os.Build;
import android.provider.Settings;
import com.onesignal.OneSignal;
import java.util.concurrent.atomic.AtomicReference;
import org.json.JSONObject;
public final class PushApplication extends Application {
 private static final AtomicReference<String> controlReport=new AtomicReference<>();
 static String takeControlReport(){return controlReport.getAndSet(null);}
 static boolean hasControlReport(){return controlReport.get()!=null;}
 @Override public void onCreate(){
  super.onCreate();
  if("control".equals(BuildConfig.ROLE)&&Build.VERSION.SDK_INT>=26){
   NotificationChannel channel=new NotificationChannel("dvolada-control-app-reports-v1","Fallos de apps",NotificationManager.IMPORTANCE_HIGH);
   channel.setDescription("Avisos de nuevos fallos para los administradores de Dvolada Control.");
   channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
   channel.setSound(Settings.System.DEFAULT_NOTIFICATION_URI,new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
   channel.enableVibration(true);
   getSystemService(NotificationManager.class).createNotificationChannel(channel);
  }
  if(!"control".equals(BuildConfig.ROLE)&&Build.VERSION.SDK_INT>=26){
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
   if("control".equals(BuildConfig.ROLE)){
    final JSONObject data=event.getNotification().getAdditionalData();
    if(data==null||!"control-app-report".equals(data.optString("type")))return;
    final String id=data.optString("report");
    if(!id.matches("[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}"))return;
    controlReport.set(id);
   }
   // Never honor notification URLs or cross-role paths. The authenticated app
   // loads its own entry and obtains the current order state from the server.
   startActivity(new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP));
  });
 }
}

