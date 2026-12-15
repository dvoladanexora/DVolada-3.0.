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
 @Override protected boolean followsSystemChrome(){return "restaurant".equals(role());}
 // The WebView protocol remains the already-published 1.0.6 protocol.
 @Override protected String appVersion(){return "1.0.6";}
 @Override protected void configureWebView(WebView view){if(pushWeb==null){pushWeb=view;NativePush.attach(this,view);}}
}
