package hn.nexora.dvolada.mobile;
import android.app.Application;
import android.content.Intent;
import com.onesignal.OneSignal;
public final class PushApplication extends Application {
 @Override public void onCreate(){
  super.onCreate();
  OneSignal.setConsentRequired(true);
  OneSignal.initWithContext(this,BuildConfig.ONESIGNAL_APP_ID);
  OneSignal.getNotifications().addClickListener(event->{
   // Never honor notification URLs or cross-role paths. The authenticated app
   // loads its own entry and obtains the current order state from the server.
   startActivity(new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP));
  });
 }
}
