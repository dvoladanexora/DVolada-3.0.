package hn.nexora.dvolada.mobile;
import hn.nexora.dvolada.nativeapp.StandaloneActivity;
public final class MainActivity extends StandaloneActivity {
 @Override protected String startUrl(){return AppConfig.START_URL;}
 @Override protected String appName(){return AppConfig.NAME;}
 @Override protected String role(){return AppConfig.ROLE;}
}
