package hn.nexora.dvolada.mobile;
import hn.nexora.dvolada.nativeapp.StandaloneActivity;
public final class MainActivity extends StandaloneActivity {
 @Override protected String startUrl(){
  String mode=getIntent().getStringExtra(ROLE_MODE_EXTRA);
  if ((("courier".equals(role()) && ("register".equals(mode)||"login".equals(mode)))
    || ("restaurant".equals(role()) && ("affiliate".equals(mode)||"login".equals(mode)))))
   return AppConfig.START_URL+"&mode="+mode;
  return AppConfig.START_URL;
 }
 @Override protected String appName(){return AppConfig.NAME;}
 @Override protected String role(){return AppConfig.ROLE;}
}
