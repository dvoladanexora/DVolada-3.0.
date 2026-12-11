package hn.dvolada.app;
import android.graphics.Color;
import android.view.Gravity;
import android.widget.Button;
import android.widget.FrameLayout;
import com.journeyapps.barcodescanner.CaptureActivity;
import com.journeyapps.barcodescanner.DecoratedBarcodeView;
import com.journeyapps.barcodescanner.camera.CameraSettings;

public class PulpeScannerActivity extends CaptureActivity {
 private boolean torch=false;
 @Override protected DecoratedBarcodeView initializeContent(){
  DecoratedBarcodeView scanner=super.initializeContent();
  CameraSettings settings=scanner.getBarcodeView().getCameraSettings();
  settings.setAutoFocusEnabled(true);
  settings.setContinuousFocusEnabled(true);
  scanner.getBarcodeView().setCameraSettings(settings);
  Button light=new Button(this); light.setText("Encender linterna");light.setAllCaps(false);light.setTextColor(Color.WHITE);light.setBackgroundColor(0xff421683);
  int margin=(int)(20*getResources().getDisplayMetrics().density);
  FrameLayout.LayoutParams p=new FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT,FrameLayout.LayoutParams.WRAP_CONTENT,Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);p.bottomMargin=margin;
  addContentView(light,p);
  light.setOnClickListener(v->{torch=!torch;if(torch)scanner.setTorchOn();else scanner.setTorchOff();light.setText(torch?"Apagar linterna":"Encender linterna");});
  return scanner;
 }
}
