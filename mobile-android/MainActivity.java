package hn.nexora.dvolada.mobile;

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

/** Online role app. Browser-managed authentication; no native credential bridge. */
public final class MainActivity extends Activity {
 private TextView status;
 private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  LinearLayout panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);panel.setGravity(Gravity.CENTER);
  panel.setPadding(dp(26),dp(36),dp(26),dp(36));panel.setBackgroundColor(Color.rgb(255,249,245));
  try(InputStream input=getAssets().open("app_logo.png")){ImageView logo=new ImageView(this);logo.setImageBitmap(BitmapFactory.decodeStream(input));logo.setContentDescription(AppConfig.NAME);logo.setScaleType(ImageView.ScaleType.FIT_CENTER);panel.addView(logo,new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT,dp(130)));}catch(IOException missing){/* Text name remains available. */}
  TextView brand=new TextView(this);brand.setText(AppConfig.NAME);brand.setTextSize(22);brand.setTextColor(Color.parseColor(AppConfig.COLOR));brand.setTypeface(Typeface.DEFAULT,Typeface.BOLD);brand.setGravity(Gravity.CENTER);panel.addView(brand);
  TextView description=new TextView(this);description.setText(AppConfig.DESCRIPTION);description.setTextSize(17);description.setTextColor(Color.rgb(57,39,31));description.setGravity(Gravity.CENTER);description.setPadding(0,dp(18),0,dp(24));panel.addView(description);
  TextView environment=new TextView(this);environment.setText("Versión de pruebas · necesita Internet");environment.setGravity(Gravity.CENTER);environment.setTextColor(Color.rgb(84,69,63));environment.setPadding(0,0,0,dp(20));panel.addView(environment);
  Button enter=new Button(this);enter.setText("Abrir "+AppConfig.NAME);enter.setAllCaps(false);enter.setTextSize(16);panel.addView(enter);enter.setOnClickListener(new View.OnClickListener(){@Override public void onClick(View view){openApp();}});
  status=new TextView(this);status.setTextSize(14);status.setTextColor(Color.rgb(84,69,63));status.setGravity(Gravity.CENTER);status.setPadding(0,dp(20),0,0);panel.addView(status);
  TextView powered=new TextView(this);powered.setText("Nexora Systems");powered.setGravity(Gravity.CENTER);powered.setPadding(0,dp(32),0,0);powered.setTextColor(Color.rgb(105,87,76));panel.addView(powered);
  panel.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener(){@Override public WindowInsets onApplyWindowInsets(View view,WindowInsets insets){view.setPadding(dp(26),dp(26)+insets.getSystemWindowInsetTop(),dp(26),dp(26)+insets.getSystemWindowInsetBottom());return insets;}});
  setContentView(panel);if(state==null)openApp();
 }
 private void openApp(){
  try{
   Intent browser=new Intent(Intent.ACTION_VIEW,Uri.parse(AppConfig.START_URL));browser.addCategory(Intent.CATEGORY_BROWSABLE);
   Bundle extra=new Bundle();extra.putBinder("android.support.customtabs.extra.SESSION",null);browser.putExtras(extra);
   browser.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR",Color.parseColor(AppConfig.COLOR));
   browser.putExtra("android.support.customtabs.extra.TITLE_VISIBILITY",1);
   browser.putExtra(Intent.EXTRA_REFERRER,Uri.parse("android-app://"+getPackageName()));
   try{getPackageManager().getPackageInfo("com.android.chrome",0);browser.setPackage("com.android.chrome");}catch(PackageManager.NameNotFoundException missing){/* Default HTTPS browser. */}
   startActivity(browser);status.setText("Tu app está conectada a Dvolada. Podés volver a abrirla aquí.");
  }catch(ActivityNotFoundException error){status.setText("Instalá o habilitá un navegador actualizado y volvé a abrir la app.");}
 }
}
