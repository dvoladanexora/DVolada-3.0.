package hn.nexora.dvoladacontrol;
import hn.nexora.dvolada.nativeapp.StandaloneActivity;
public final class MainActivity extends StandaloneActivity {
 @Override protected String startUrl(){return "https://dvolada-qa.dvoladanexora.workers.dev/cuenta?panel=control&native=1.0.3";}
 @Override protected String appName(){return "Dvolada Control";}
 @Override protected String role(){return "control";}
}
