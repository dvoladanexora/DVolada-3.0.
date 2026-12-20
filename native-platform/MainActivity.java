package hn.nexora.dvolada.dvolada_cliente;
import android.content.SharedPreferences;
import androidx.annotation.NonNull;
import com.onesignal.OneSignal;
import com.onesignal.Continue;
import io.flutter.embedding.android.FlutterActivity;
import io.flutter.embedding.engine.FlutterEngine;
import io.flutter.plugin.common.MethodChannel;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

public final class MainActivity extends FlutterActivity {
 private final AtomicInteger epoch=new AtomicInteger();
 private SharedPreferences settings(){return getSharedPreferences("dvolada_push_v1",MODE_PRIVATE);}
 private Map<String,Object> state(){
  Map<String,Object> out=new HashMap<>();
  boolean permission=OneSignal.getNotifications().getPermission();
  boolean optedIn=OneSignal.getUser().getPushSubscription().getOptedIn();
  String alias=settings().getString("alias","");
  boolean requested=!alias.isEmpty();
  String id=OneSignal.getUser().getPushSubscription().getId();
  out.put("permission",permission);
  out.put("optedIn",optedIn);
  out.put("requested",requested);
  out.put("registered",requested&&permission&&optedIn&&id!=null&&!id.isEmpty()&&alias.equals(OneSignal.getUser().getExternalId()));
  return out;
 }
 @Override public void configureFlutterEngine(@NonNull FlutterEngine engine){
  super.configureFlutterEngine(engine);
  new MethodChannel(engine.getDartExecutor().getBinaryMessenger(),"hn.nexora.dvolada/push").setMethodCallHandler((call,result)->{
   try{
    switch(call.method){
    case "claimPrompt":
     if(settings().getBoolean("prompt_seen",false)){result.success(false);return;}
     result.success(settings().edit().putBoolean("prompt_seen",true).commit());return;
    case "status":result.success(state());return;
    case "disable":
     epoch.incrementAndGet();
     settings().edit().remove("alias").commit();
     OneSignal.getUser().getPushSubscription().optOut();
     OneSignal.getNotifications().clearAllNotifications();
     OneSignal.logout();OneSignal.setConsentGiven(false);
     result.success(state());return;
    case "enable":case "refresh":
     String alias=call.argument("externalId"),jwt=call.argument("jwt"),appId=call.argument("appId");
     if(alias==null||jwt==null||!alias.matches("dvolada-qa:"+("control".equals(BuildConfig.ROLE)?"control-session":BuildConfig.ROLE)+":[0-9a-fA-F-]{36}")||jwt.length()>4096||jwt.split("\\.").length!=3||("control".equals(BuildConfig.ROLE)&&!BuildConfig.ONESIGNAL_APP_ID.equals(appId))){
      result.error("INVALID_IDENTITY","Identidad inválida",null);return;
     }
     boolean same=alias.equals(settings().getString("alias",""));
     if("refresh".equals(call.method)&&!same){result.error("SESSION_CHANGED","Volvé a activar las notificaciones",null);return;}
     OneSignal.setConsentGiven(true);
     final int attempt=epoch.incrementAndGet();
     if(!alias.equals(OneSignal.getUser().getExternalId()))OneSignal.getUser().getPushSubscription().optOut();
     OneSignal.login(alias,jwt);
     if("refresh".equals(call.method)){
      if(OneSignal.getNotifications().getPermission())OneSignal.getUser().getPushSubscription().optIn();
      result.success(state());return;
     }
     OneSignal.getNotifications().requestPermission(false,Continue.with(response->runOnUiThread(()->{
      if(attempt!=epoch.get()){result.error("SESSION_CHANGED","Sesión modificada",null);return;}
      if(response.isSuccess()&&Boolean.TRUE.equals(response.getData())){
       settings().edit().putString("alias",alias).commit();
       OneSignal.getUser().getPushSubscription().optIn();
      }else{
       settings().edit().remove("alias").commit();
       OneSignal.getUser().getPushSubscription().optOut();
       OneSignal.logout();OneSignal.setConsentGiven(false);
      }
      result.success(state());
     })));return;
    default:result.notImplemented();
    }
   }catch(Exception ignored){result.error("PUSH_UNAVAILABLE","Notificaciones no disponibles",null);}
  });
 }
}
