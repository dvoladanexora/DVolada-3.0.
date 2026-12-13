package hn.nexora.dvoladacontrol;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.graphics.Color;
import android.graphics.BitmapFactory;
import android.widget.ImageView;
import java.io.InputStream;
import java.io.IOException;
import android.graphics.Typeface;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Dedicated Control entry point. Authentication stays in the browser with the
 * existing server-verified Google identity; the APK contains no admin secrets. */
public final class MainActivity extends Activity {
 private static final Uri CONTROL=Uri.parse("https://dvolada-qa.dvoladanexora.workers.dev/cuenta?panel=control&brand=1.0.2");
 private TextView status;
 private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  LinearLayout panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);panel.setGravity(Gravity.CENTER);panel.setPadding(dp(28),dp(40),dp(28),dp(40));panel.setBackgroundColor(Color.rgb(255,249,245));
  try(InputStream input=getAssets().open("app_logo.png")){ImageView logo=new ImageView(this);logo.setImageBitmap(BitmapFactory.decodeStream(input));logo.setContentDescription("Dvolada Control");logo.setScaleType(ImageView.ScaleType.FIT_CENTER);panel.addView(logo,new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT,dp(130)));}catch(IOException missing){/* Text name remains available. */}
  TextView brand=new TextView(this);brand.setText("Dvolada Control");brand.setTextColor(Color.rgb(184,65,17));brand.setTextSize(22);brand.setTypeface(Typeface.DEFAULT,Typeface.BOLD);brand.setGravity(Gravity.CENTER);panel.addView(brand);
  TextView note=new TextView(this);note.setText("Acceso exclusivo para Gerardo y Dani.\n\nIngresá con tu cuenta de Google autorizada.");note.setTextSize(17);note.setTextColor(Color.rgb(57,39,31));note.setGravity(Gravity.CENTER);note.setPadding(0,dp(24),0,dp(24));panel.addView(note);
  Button enter=new Button(this);enter.setText("Entrar a Dvolada Control");enter.setAllCaps(false);enter.setTextSize(17);panel.addView(enter);enter.setOnClickListener(new View.OnClickListener(){@Override public void onClick(View view){openControl();}});
  status=new TextView(this);status.setTextSize(14);status.setPadding(0,dp(20),0,0);status.setGravity(Gravity.CENTER);status.setTextColor(Color.rgb(84,69,63));panel.addView(status);
  TextView powered=new TextView(this);powered.setText("Nexora Systems");powered.setGravity(Gravity.CENTER);powered.setPadding(0,dp(35),0,0);powered.setTextColor(Color.rgb(105,87,76));panel.addView(powered);
  panel.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener(){@Override public WindowInsets onApplyWindowInsets(View view,WindowInsets insets){view.setPadding(dp(28),dp(28)+insets.getSystemWindowInsetTop(),dp(28),dp(28)+insets.getSystemWindowInsetBottom());return insets;}});setContentView(panel);
  if(state==null)openControl();
 }
 private void openControl(){
  try{
   // Custom Tabs use a browser's trusted Google sign-in, avoiding an embedded
   // WebView and avoiding any native JavaScript bridge or credential handling.
   Intent browser=new Intent(Intent.ACTION_VIEW,CONTROL);browser.addCategory(Intent.CATEGORY_BROWSABLE);
   Bundle extra=new Bundle();extra.putBinder("android.support.customtabs.extra.SESSION",null);browser.putExtras(extra);
   browser.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR",Color.rgb(232,95,35));browser.putExtra("android.support.customtabs.extra.TITLE_VISIBILITY",1);
   try{getPackageManager().getPackageInfo("com.android.chrome",0);browser.setPackage("com.android.chrome");}catch(PackageManager.NameNotFoundException missing){/* Use the default HTTPS browser. */}
   startActivity(browser);status.setText("El acceso y los permisos se comprueban en Dvolada Control.");
  }catch(ActivityNotFoundException error){status.setText("Instalá o habilitá un navegador actualizado para abrir Control.");}
 }
}
