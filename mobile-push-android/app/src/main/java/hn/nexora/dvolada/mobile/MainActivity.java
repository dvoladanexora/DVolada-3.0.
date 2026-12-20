package hn.nexora.dvolada.mobile;
import android.webkit.WebView;
import android.content.Intent;
import hn.nexora.dvolada.nativeapp.StandaloneActivity;
public final class MainActivity extends StandaloneActivity {
 private WebView pushWeb;
 @Override protected String startUrl(){
  String url="https://dvolada-qa.dvoladanexora.workers.dev"+BuildConfig.ENTRY+"?native="+appVersion();
  if("control".equals(role())){String id=PushApplication.takeControlReport();return url+"&panel=control"+(id==null?"":"&notice=app-report&report="+id);}
  String mode=getIntent().getStringExtra(ROLE_MODE_EXTRA);
  if(("courier".equals(role())&&("register".equals(mode)||"login".equals(mode)))||("restaurant".equals(role())&&("affiliate".equals(mode)||"login".equals(mode))))url+="&mode="+mode;
  return url;
 }
 @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);setIntent(intent);if("control".equals(role())&&pushWeb!=null&&PushApplication.hasControlReport())pushWeb.loadUrl(startUrl());}
 @Override protected String appName(){return getString(R.string.app_name);}
 @Override protected String role(){return BuildConfig.ROLE;}
 @Override protected boolean followsSystemChrome(){return true;}
 // The WebView protocol remains the already-published 1.0.6 protocol.
 @Override protected String appVersion(){return "1.0.6";}
 @Override protected void configureWebView(WebView view){if(pushWeb==null){pushWeb=view;NativePush.attach(this,view);attachChrome(view);}}

 private static final String QA="https://dvolada-qa.dvoladanexora.workers.dev";
 private void attachChrome(WebView view){
  if(!androidx.webkit.WebViewFeature.isFeatureSupported(androidx.webkit.WebViewFeature.WEB_MESSAGE_LISTENER))return;
  androidx.webkit.WebViewCompat.addWebMessageListener(view,"DvoladaChrome",java.util.Collections.singleton(QA),
   (web,message,origin,main,reply)->{
    if(!main||web!=pushWeb||!QA.equals(origin.toString())||web.getUrl()==null||!web.getUrl().startsWith(QA+"/"))return;
    if(message.getType()!=androidx.webkit.WebMessageCompat.TYPE_STRING)return;
    String action=message.getData();
    if("dark".equals(action)||"light".equals(action)){applyQaBars("dark".equals(action));return;}
    if(!"status".equals(action)||!"customer".equals(role()))return;
    try{
     org.json.JSONObject state=new org.json.JSONObject();
     state.put("allowed",noticeEnabled());
     try{
      String subscription=com.onesignal.OneSignal.getUser().getPushSubscription().getId();
      state.put("registered",subscription!=null&&!subscription.isEmpty());
      state.put("opted",com.onesignal.OneSignal.getUser().getPushSubscription().getOptedIn());
      state.put("sdk",true);
     }catch(RuntimeException unavailable){state.put("sdk",false);}
     reply.postMessage(state.toString());
    }catch(Exception ignored){/* No payload logging. */}
   });
 }
 @Override protected String orderChannel(){
  return "control".equals(role())?"dvolada-control-app-reports-v1":"dvolada-orders-v1";
 }
 private String ui;
 @Override protected void onTrustedDocument(WebView view){
  if(view!=pushWeb)return;
  if(ui==null){
   try(java.io.InputStream stream=getAssets().open("qa-ui.js");
       java.util.Scanner scanner=new java.util.Scanner(stream,"UTF-8")){
    ui=scanner.useDelimiter("\\A").next();
   }catch(java.io.IOException unavailable){return;}
  }
  view.evaluateJavascript(ui,null);
 }
 @Override protected void onResume(){
  super.onResume();
  if(pushWeb!=null&&pushWeb.getUrl()!=null&&pushWeb.getUrl().startsWith(QA+"/"))onTrustedDocument(pushWeb);
 }
}
