package hn.nexora.dvolada.mobile;
import android.app.Activity;
import android.net.Uri;
import android.webkit.WebView;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import androidx.webkit.JavaScriptReplyProxy;
import com.onesignal.OneSignal;
import com.onesignal.Continue;
import org.json.JSONObject;
import java.util.Collections;
import java.util.concurrent.atomic.AtomicInteger;

/** A main-frame, exact-origin bridge. JWTs are issued by the authenticated QA
 * server and verified by OneSignal; JavaScript cannot select another identity. */
final class NativePush {
 private static final String ORIGIN="https://dvolada-qa.dvoladanexora.workers.dev";
 static void attach(Activity activity,WebView view){
  if(!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER))return;
  final AtomicInteger epoch=new AtomicInteger();
  WebViewCompat.addWebMessageListener(view,"DvoladaPush",Collections.singleton(ORIGIN),(web,message,origin,main,reply)->{
   if(!main||!ORIGIN.equals(origin.toString())||!trusted(web.getUrl()))return;
   String raw=message.getData();if(raw==null||raw.length()>8192)return;
   try{
    JSONObject request=new JSONObject(raw);int id=request.getInt("id");if(id<1)return;
    String action=request.getString("action");
    if("status".equals(action)){reply(reply,id,null);return;}
    if("disable".equals(action)){
     epoch.incrementAndGet();
     OneSignal.getUser().getPushSubscription().optOut();OneSignal.getNotifications().clearAllNotifications();
     OneSignal.logout();OneSignal.setConsentGiven(false);reply(reply,id,null);return;
    }
    if(!"enable".equals(action)&&!"refresh".equals(action)){reply(reply,id,"INVALID_ACTION");return;}
    String externalId=request.getString("externalId"),jwt=request.getString("jwt");
    if(("control".equals(BuildConfig.ROLE)&&!BuildConfig.ONESIGNAL_APP_ID.equals(request.optString("appId")))||!externalId.matches("dvolada-qa:"+("control".equals(BuildConfig.ROLE)?"control-session":BuildConfig.ROLE)+":[0-9a-fA-F-]{36}")||jwt.length()>4096||jwt.split("\\.").length!=3){reply(reply,id,"INVALID_IDENTITY");return;}
    OneSignal.setConsentGiven(true);
    final int attempt=epoch.incrementAndGet();
    if(!externalId.equals(OneSignal.getUser().getExternalId()))OneSignal.getUser().getPushSubscription().optOut();
    OneSignal.login(externalId,jwt);
    if("refresh".equals(action)){reply(reply,id,null);return;}
    OneSignal.getNotifications().requestPermission(false,Continue.with(result->activity.runOnUiThread(()->{
     if(attempt!=epoch.get()){reply(reply,id,"SESSION_CHANGED");return;}
     if(result.isSuccess()&&Boolean.TRUE.equals(result.getData()))OneSignal.getUser().getPushSubscription().optIn();
     else OneSignal.getUser().getPushSubscription().optOut();
     reply(reply,id,result.isSuccess()?null:"PERMISSION_FAILED");
    })));
   }catch(Exception ignored){/* Never log credentials, JWTs or payloads. */}
  });
 }
 private static boolean trusted(String raw){if(raw==null)return false;Uri u=Uri.parse(raw);return "https".equals(u.getScheme())&&"dvolada-qa.dvoladanexora.workers.dev".equals(u.getHost())&&(!"control".equals(BuildConfig.ROLE)||("/cuenta".equals(u.getPath())||"/cuenta/".equals(u.getPath()))&&"control".equals(u.getQueryParameter("panel")))&&u.getUserInfo()==null&&(u.getPort()==-1||u.getPort()==443);}
 private static void reply(JavaScriptReplyProxy target,int id,String error){
  try{JSONObject r=new JSONObject().put("id",id).put("permission",OneSignal.getNotifications().getPermission())
   .put("optedIn",OneSignal.getUser().getPushSubscription().getOptedIn())
   .put("registered",OneSignal.getUser().getPushSubscription().getId()!=null&&!OneSignal.getUser().getPushSubscription().getId().isEmpty());
   if(error!=null)r.put("error",error);target.postMessage(r.toString());
  }catch(Exception ignored){}
 }
}

