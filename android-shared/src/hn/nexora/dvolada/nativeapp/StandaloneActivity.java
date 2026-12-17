package hn.nexora.dvolada.nativeapp;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Message;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.Settings;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.*;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;

/** Per-package WebView and cookie store. Never launches a browser for HTTPS. */
public abstract class StandaloneActivity extends Activity {
 protected static final String ROLE_MODE_EXTRA="hn.nexora.dvolada.ROLE_MODE";
 private static final String HOST="dvolada-qa.dvoladanexora.workers.dev";
 private static final String ANDROID_NOTIFICATIONS="android.permission.POST_NOTIFICATIONS";
 private static final String ORDER_CHANNEL="dvolada-orders";
 private static final int PICK=2101,LOCATION=2102,SAVE=2103,NOTIFICATIONS=2104,MAX_FILE=12*1024*1024;
 private FrameLayout root;private WebView main;private ProgressBar progress;private LinearLayout problem;private Dialog popup;
 private ValueCallback<Uri[]> fileCallback;private GeolocationPermissions.Callback locationCallback;private String locationOrigin,lastUrl;
 private byte[] pendingBytes;private String pendingUrl;
 protected abstract String startUrl();protected abstract String appName();protected abstract String role();
 protected String appVersion(){return "1.0.4";}
 protected void configureWebView(WebView view){}
 protected boolean followsSystemChrome(){return false;}
 private int webBackground(){
  if(!followsSystemChrome())return Color.rgb(255,249,245);
  android.content.res.TypedArray values=obtainStyledAttributes(new int[]{android.R.attr.colorBackground});
  try{return values.getColor(0,Color.BLACK);}finally{values.recycle();}
 }
 private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 private boolean trusted(String url){if(url==null)return false;Uri u=Uri.parse(url);return "https".equals(u.getScheme())&&HOST.equals(u.getHost())&&u.getUserInfo()==null&&(u.getPort()==-1||u.getPort()==443);}
 private boolean own(WebView v){return trusted(v.getUrl())||(v!=main&&"about:blank".equals(v.getUrl())&&main!=null&&trusted(main.getUrl()));}
 private void configureRestaurantBars(){
  final android.view.Window window=getWindow();
  final boolean night=(getResources().getConfiguration().uiMode &
    android.content.res.Configuration.UI_MODE_NIGHT_MASK)==android.content.res.Configuration.UI_MODE_NIGHT_YES;
  final int top=night?Color.rgb(14,23,37):Color.rgb(250,249,246);
  final int bottom=Build.VERSION.SDK_INT>=26?Color.rgb(255,132,45):Color.rgb(130,49,0);
  root.setBackgroundColor(top);
  window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
  if(Build.VERSION.SDK_INT>=29){
   window.setNavigationBarContrastEnforced(false);
   window.setStatusBarContrastEnforced(false);
  }
  if(Build.VERSION.SDK_INT>=30){
   window.setDecorFitsSystemWindows(false);
   window.setStatusBarColor(Color.TRANSPARENT);
   window.setNavigationBarColor(Color.TRANSPARENT);
   final int status=android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS;
   final int nav=android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
   window.getInsetsController().setSystemBarsAppearance(nav|(night?0:status),status|nav);
   final android.graphics.drawable.ColorDrawable strip=new android.graphics.drawable.ColorDrawable(bottom);
   root.getOverlay().add(strip);
   final android.graphics.Insets[] bars={android.graphics.Insets.NONE};
   Runnable paint=()->{
    int w=root.getWidth(),h=root.getHeight();
    android.graphics.Insets n=bars[0];
    if(n.bottom>0)strip.setBounds(0,h-n.bottom,w,h);
    else if(n.right>0)strip.setBounds(w-n.right,0,w,h);
    else strip.setBounds(0,0,n.left,h);
   };
   root.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->paint.run());
   root.setOnApplyWindowInsetsListener((v,insets)->{
    android.graphics.Insets safe=insets.getInsets(WindowInsets.Type.systemBars() |
      WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
    android.graphics.Insets bar=insets.getInsets(WindowInsets.Type.navigationBars());
    v.setPadding(safe.left,safe.top,safe.right,safe.bottom);
    bars[0]=bar;paint.run();
    v.invalidate();
    return WindowInsets.CONSUMED;
   });
  }else{
   // Legacy decor owns safe areas and adjustResize. Do not add extra padding.
   window.setStatusBarColor(top);
   window.setNavigationBarColor(bottom);
   View decor=window.getDecorView();
   int flags=decor.getSystemUiVisibility();
   flags=night?flags&~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR:flags|View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
   if(Build.VERSION.SDK_INT>=26)flags|=View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
   decor.setSystemUiVisibility(flags);
  }
 }
 @Override public void onCreate(Bundle state){
  super.onCreate(state);getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
  root=new FrameLayout(this);root.setBackgroundColor(Color.rgb(255,249,245));
  setContentView(root);
  if(followsSystemChrome())configureRestaurantBars();
  else root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener(){@Override public WindowInsets onApplyWindowInsets(View v,WindowInsets i){v.setPadding(0,i.getSystemWindowInsetTop(),0,i.getSystemWindowInsetBottom());return i;}});
  main=web();root.addView(main,new FrameLayout.LayoutParams(-1,-1));
  progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);progress.setMax(100);root.addView(progress,new FrameLayout.LayoutParams(-1,dp(3),Gravity.TOP));
  lastUrl=startUrl();if(!trusted(lastUrl))throw new IllegalStateException("Invalid app endpoint");if(state==null||main.restoreState(state)==null)main.loadUrl(lastUrl);
 }
 private WebView web(){
  final WebView v=new WebView(this);v.setBackgroundColor(webBackground());WebSettings s=v.getSettings();
  s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setGeolocationEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(true);
  s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  s.setSupportMultipleWindows(true);s.setJavaScriptCanOpenWindowsAutomatically(false);s.setMediaPlaybackRequiresUserGesture(true);
  s.setUserAgentString(s.getUserAgentString()+" DvoladaAndroid/"+appVersion()+" "+role());if(Build.VERSION.SDK_INT>=26)s.setSafeBrowsingEnabled(true);
  CookieManager.getInstance().setAcceptCookie(true);CookieManager.getInstance().setAcceptThirdPartyCookies(v,false);WebView.setWebContentsDebuggingEnabled(false);
  v.addJavascriptInterface(new FileSaver(v),"DvoladaFile");
  configureWebView(v);
  v.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return r.isForMainFrame()?route(w,r.getUrl().toString(),r.hasGesture()):!trusted(r.getUrl().toString());}
   @Override public boolean shouldOverrideUrlLoading(WebView w,String url){return route(w,url,false);}
   @Override public void onPageStarted(WebView w,String url,Bitmap icon){if(!trusted(url)&&!(w!=main&&"about:blank".equals(url)&&main!=null&&trusted(main.getUrl()))){w.stopLoading();if(w==main)error("Este enlace no pertenece a Dvolada. Usá Volver a intentar para continuar.");else if(popup!=null)popup.dismiss();return;}if(w==main){lastUrl=url;if(problem!=null)problem.setVisibility(View.GONE);if(progress!=null)progress.setVisibility(View.VISIBLE);}}
   @Override public void onPageFinished(WebView w,String url){CookieManager.getInstance().flush();if(w==main&&progress!=null)progress.setVisibility(View.GONE);if(own(w))w.evaluateJavascript("Object.defineProperty(navigator,'standalone',{value:true,configurable:true});window.dispatchEvent(new Event('appinstalled'));window.print=function(){location.href='dvolada-native:print'};",null);}
   @Override public void onReceivedError(WebView w,WebResourceRequest r,WebResourceError e){if(w==main&&r.isForMainFrame())error("No pudimos conectar. Revisá Internet y volvé a intentar.");}
   @Override public void onReceivedSslError(WebView w,SslErrorHandler handler,SslError e){handler.cancel();if(w==main)error("No se pudo comprobar la conexión segura. Revisá la fecha y la conexión del teléfono.");}
  });
  v.setWebChromeClient(new WebChromeClient(){
   @Override public void onProgressChanged(WebView w,int n){if(w==main&&progress!=null)progress.setProgress(n);}
   @Override public void onGeolocationPermissionsShowPrompt(String origin,GeolocationPermissions.Callback callback){
    if(!trusted(origin)){callback.invoke(origin,false,false);return;}
    if(checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED||checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED){callback.invoke(origin,true,false);return;}
    if(locationCallback!=null)locationCallback.invoke(locationOrigin,false,false);locationCallback=callback;locationOrigin=origin;requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},LOCATION);
   }
   @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> callback,FileChooserParams params){
    if(!own(w))return false;if(fileCallback!=null)fileCallback.onReceiveValue(null);fileCallback=callback;Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);
    String[] accept=params.getAcceptTypes();i.setType(accept.length==1&&accept[0].contains("/")?accept[0]:"*/*");i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
    try{startActivityForResult(i,PICK);}catch(ActivityNotFoundException e){fileCallback=null;callback.onReceiveValue(null);}return true;
   }
   @Override public boolean onJsAlert(WebView w,String url,String message,final JsResult result){new AlertDialog.Builder(StandaloneActivity.this).setMessage(message).setPositiveButton("Aceptar",(android.content.DialogInterface.OnClickListener)null).setOnDismissListener(new android.content.DialogInterface.OnDismissListener(){@Override public void onDismiss(android.content.DialogInterface d){result.confirm();}}).show();return true;}
   @Override public boolean onCreateWindow(WebView parent,boolean isDialog,boolean gesture,Message message){
    if(!gesture||!own(parent))return false;if(popup!=null)popup.dismiss();final WebView child=web();popup=new Dialog(StandaloneActivity.this);popup.setContentView(child);
    popup.setOnDismissListener(new android.content.DialogInterface.OnDismissListener(){@Override public void onDismiss(android.content.DialogInterface d){child.destroy();}});popup.show();popup.getWindow().setLayout(-1,-1);
    ((WebView.WebViewTransport)message.obj).setWebView(child);message.sendToTarget();return true;
   }
   @Override public void onCloseWindow(WebView w){if(popup!=null)popup.dismiss();}
  });
  v.setDownloadListener(new DownloadListener(){@Override public void onDownloadStart(String url,String agent,String disposition,String mime,long length){
   if(!own(v))return;String name=URLUtil.guessFileName(url,disposition,mime);
   if(url.startsWith("blob:https://"+HOST+"/"))v.evaluateJavascript("(async()=>{try{let b=await(await fetch("+JSONObject.quote(url)+")).blob();if(b.size>"+MAX_FILE+")throw 0;let r=new FileReader();r.onload=()=>DvoladaFile.saveBlob(String(r.result).split(',')[1],b.type,"+JSONObject.quote(name)+");r.readAsDataURL(b)}catch(e){alert('No se pudo preparar el archivo.')}})()",null);
   else if(trusted(url)){pendingUrl=url;pendingBytes=null;saveDialog(name,mime);}
   else if(url.startsWith("data:")&&url.length()<MAX_FILE*2){try{int comma=url.indexOf(',');pendingBytes=url.substring(0,comma).contains(";base64")?Base64.decode(url.substring(comma+1),Base64.DEFAULT):java.net.URLDecoder.decode(url.substring(comma+1),"UTF-8").getBytes("UTF-8");pendingUrl=null;saveDialog(name,mime);}catch(Exception e){toast("No se pudo preparar el archivo.");}}
  }});return v;
 }
 private boolean route(WebView v,String url,boolean gesture){
  if(gesture&&v==main&&own(v)&&"courier".equals(role())&&"/repartidores/".equals(Uri.parse(v.getUrl()).getPath())&&openDeliveryDirections(Uri.parse(url)))return true;
  if("dvolada-native:kitchen-orientation/landscape".equals(url)||"dvolada-native:kitchen-orientation/auto".equals(url)){
   if(v==main&&own(v)&&"restaurant".equals(role())&&"/restaurantes/".equals(Uri.parse(v.getUrl()).getPath())){
    setRequestedOrientation(url.endsWith("/landscape")?ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE:ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
   }
   return true;
  }
  if("dvolada-native:notification-settings".equals(url)){
   if(v==main&&own(v)&&!"control".equals(role()))showAndroidNoticeSettings();return true;
  }
  if(url.startsWith("dvolada-native:print")){if(own(v))((PrintManager)getSystemService(Context.PRINT_SERVICE)).print(appName(),v.createPrintDocumentAdapter(appName()),new PrintAttributes.Builder().build());return true;}
  if(trusted(url)&&"customer".equals(role())&&own(v)&&openRoleApp(Uri.parse(url))){if(v!=main&&popup!=null)popup.dismiss();return true;}
  if(trusted(url)||"about:blank".equals(url)&&v!=main)return false;final Uri u=Uri.parse(url);String scheme=u.getScheme();
  if("tel".equals(scheme)){launch(new Intent(Intent.ACTION_DIAL,u));return true;}if("mailto".equals(scheme)){launch(new Intent(Intent.ACTION_SENDTO,u));return true;}
  if("whatsapp".equals(scheme)||"https".equals(scheme)&&"wa.me".equals(u.getHost())){
   Uri target="whatsapp".equals(scheme)?u:new Uri.Builder().scheme("whatsapp").authority("send").appendQueryParameter("phone",u.getPath().replace("/","")).appendQueryParameter("text",u.getQueryParameter("text")).build();
   try{startActivity(new Intent(Intent.ACTION_VIEW,target).setPackage("com.whatsapp"));}catch(ActivityNotFoundException e){try{startActivity(new Intent(Intent.ACTION_VIEW,target).setPackage("com.whatsapp.w4b"));}catch(ActivityNotFoundException absent){toast("WhatsApp no está disponible en este teléfono.");}}return true;
  }
  if("https".equals(scheme))new AlertDialog.Builder(this).setTitle("Enlace externo").setMessage("Este enlace está fuera de Dvolada. Podés copiarlo si lo necesitás.").setPositiveButton("Copiar enlace",new android.content.DialogInterface.OnClickListener(){@Override public void onClick(android.content.DialogInterface d,int which){((ClipboardManager)getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Enlace",url));}}).setNegativeButton("Cerrar",null).show();return true;
 }
 private boolean openDeliveryDirections(Uri u){
  if(!"https".equals(u.getScheme())||!"www.google.com".equals(u.getHost())||!"/maps/dir/".equals(u.getPath())
    ||u.getPort()!=-1||u.getUserInfo()!=null||u.getFragment()!=null||!"1".equals(u.getQueryParameter("api"))
    ||u.getQueryParameterNames().size()!=2||u.getQueryParameters("api").size()!=1||u.getQueryParameters("destination").size()!=1)return false;
  String target=u.getQueryParameter("destination");
  if(target==null||!target.matches("-?\\d{1,3}(\\.\\d{1,12})?,-?\\d{1,3}(\\.\\d{1,12})?"))return false;
  String[] pair=target.split(",");
  if(Math.abs(Double.parseDouble(pair[0]))>90||Math.abs(Double.parseDouble(pair[1]))>180)return false;
  try{startActivity(new Intent(Intent.ACTION_VIEW,u).setPackage("com.google.android.apps.maps"));return true;}
  catch(ActivityNotFoundException e){return false;}
 }
 private boolean openRoleApp(Uri destination){
  String path=destination.getPath();
  boolean courier="/repartidores/".equals(path)||"/repartidores".equals(path);
  boolean restaurant="/restaurantes/".equals(path)||"/restaurantes".equals(path);
  if(!courier&&!restaurant)return false;
  String slug=courier?"repartidores":"restaurantes", name=courier?"Repartidores":"Restaurantes";
  String mode=destination.getQueryParameter("mode");
  if(!"login".equals(mode)&&!(courier?"register".equals(mode):"affiliate".equals(mode)))mode=null;
  Intent i=new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
   .setClassName("hn.nexora.dvolada."+slug+".pruebas","hn.nexora.dvolada.mobile.MainActivity");
  if(mode!=null)i.putExtra(ROLE_MODE_EXTRA,mode);
  try{startActivity(i);}catch(ActivityNotFoundException e){
   new AlertDialog.Builder(this).setTitle("Dvolada "+name).setMessage("Instalá la APK de Dvolada "+name+" de Pruebas y volvé a tocar este acceso.").setPositiveButton("Entendido",null).show();
  }
  return true;
 }
 private NotificationManager noticeManager(){return (NotificationManager)getSystemService(Context.NOTIFICATION_SERVICE);}
 private boolean noticeEnabled(){
  NotificationManager nm=noticeManager();
  if(nm==null||(Build.VERSION.SDK_INT>=33&&checkSelfPermission(ANDROID_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED))return false;
  if(Build.VERSION.SDK_INT>=24&&!nm.areNotificationsEnabled())return false;
  if(Build.VERSION.SDK_INT>=26){
   NotificationChannel channel=nm.getNotificationChannel(ORDER_CHANNEL);
   if(channel!=null&&channel.getImportance()==NotificationManager.IMPORTANCE_NONE)return false;
  }
  return true;
 }
 private void showAndroidNoticeSettings(){
  boolean enabled=noticeEnabled();
  AlertDialog.Builder dialog=new AlertDialog.Builder(this).setTitle("Notificaciones de Android")
   .setMessage((enabled?"El permiso está activo.":"El permiso está desactivado.")+
    " La prueba es local. Los avisos de pedidos con la app cerrada todavía no están conectados.")
   .setNegativeButton("Cerrar",null);
  if(enabled)dialog.setPositiveButton("Probar notificación",(d,w)->testLocalNotice());
  else if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(ANDROID_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
   dialog.setPositiveButton("Solicitar permiso",(d,w)->requestPermissions(new String[]{ANDROID_NOTIFICATIONS},NOTIFICATIONS));
   dialog.setNeutralButton("Abrir ajustes",(d,w)->openNoticeSettings());
  }else dialog.setPositiveButton("Abrir ajustes",(d,w)->openNoticeSettings());
  dialog.show();
 }
 private void openNoticeSettings(){
  Intent i=Build.VERSION.SDK_INT>=26
   ?new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName())
   :new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.fromParts("package",getPackageName(),null));
  launch(i);
 }
 @SuppressWarnings("deprecation") private void testLocalNotice(){
  if(!noticeEnabled()){toast("El permiso de notificaciones está desactivado.");return;}
  NotificationManager nm=noticeManager();
  Notification.Builder builder;
  if(Build.VERSION.SDK_INT>=26){
   NotificationChannel channel=new NotificationChannel(ORDER_CHANNEL,"Avisos de pedidos",NotificationManager.IMPORTANCE_DEFAULT);
   channel.setDescription("Avisos de Dvolada");channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
   nm.createNotificationChannel(channel);
   builder=new Notification.Builder(this,ORDER_CHANNEL);
  }else builder=new Notification.Builder(this).setDefaults(Notification.DEFAULT_ALL);
  try{
   nm.notify(2401,builder.setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("Dvolada: aviso de prueba")
    .setContentText("Prueba local de notificaciones en este teléfono.").setVisibility(Notification.VISIBILITY_PRIVATE)
    .setAutoCancel(true).build());
  }catch(SecurityException denied){toast("Android no permitió la notificación.");}
 }
 private void launch(Intent i){try{startActivity(i);}catch(ActivityNotFoundException e){toast("No hay una aplicación compatible en este teléfono.");}}
 private void saveDialog(String name,String mime){
  if(pendingBytes!=null&&pendingBytes.length>MAX_FILE){pendingBytes=null;toast("El archivo es demasiado grande.");return;}
  String safe=name.replaceAll("[^a-zA-Z0-9_. ()-]","_");safe=safe.substring(0,Math.min(safe.length(),120));Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType(mime!=null&&mime.matches("[a-zA-Z0-9.+-]+/[a-zA-Z0-9.+-]+")?mime:"application/octet-stream");i.putExtra(Intent.EXTRA_TITLE,safe);
  try{startActivityForResult(i,SAVE);}catch(ActivityNotFoundException e){pendingBytes=null;pendingUrl=null;toast("No se pudo abrir Guardar archivo.");}
 }
 public final class FileSaver {
  private final WebView owner;FileSaver(WebView v){owner=v;}
  @JavascriptInterface public void saveBlob(final String encoded,final String mime,final String name){if(encoded==null||encoded.length()>MAX_FILE*2)return;runOnUiThread(new Runnable(){@Override public void run(){if(!own(owner))return;try{pendingBytes=Base64.decode(encoded,Base64.DEFAULT);pendingUrl=null;saveDialog(name==null?"Dvolada-archivo":name,mime);}catch(IllegalArgumentException e){toast("Archivo inválido.");}}});}
 }
 @Override protected void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(request==PICK&&fileCallback!=null){Uri[] selected=result==RESULT_OK?WebChromeClient.FileChooserParams.parseResult(result,data):null;if(selected!=null)for(Uri u:selected)if(!"content".equals(u.getScheme())){selected=null;break;}fileCallback.onReceiveValue(selected);fileCallback=null;}
  if(request==SAVE){final Uri target=result==RESULT_OK&&data!=null?data.getData():null;final byte[] bytes=pendingBytes;final String url=pendingUrl,cookie=url==null?null:CookieManager.getInstance().getCookie(url);pendingBytes=null;pendingUrl=null;if(target==null)return;
   new Thread(new Runnable(){@Override public void run(){try(OutputStream out=getContentResolver().openOutputStream(target)){
    if(bytes!=null)out.write(bytes);else if(trusted(url)){HttpURLConnection connection=(HttpURLConnection)new URL(url).openConnection();connection.setInstanceFollowRedirects(false);connection.setConnectTimeout(20000);connection.setReadTimeout(30000);if(cookie!=null)connection.setRequestProperty("Cookie",cookie);if("restaurant".equals(role()))connection.setRequestProperty("X-Dvolada-Restaurant","1");if("control".equals(role()))connection.setRequestProperty("X-Dvolada-Admin","1");try{if(connection.getResponseCode()!=200)throw new java.io.IOException("Download not confirmed");try(InputStream input=connection.getInputStream()){byte[] b=new byte[16384];int n,total=0;while((n=input.read(b))!=-1){total+=n;if(total>MAX_FILE)throw new java.io.IOException("File too large");out.write(b,0,n);}}}finally{connection.disconnect();}}else throw new java.io.IOException("Invalid download");
    runOnUiThread(new Runnable(){@Override public void run(){toast("Archivo guardado.");}});
   }catch(Exception e){runOnUiThread(new Runnable(){@Override public void run(){toast("No se pudo guardar el archivo. Volvé a intentar.");}});}}}).start();
  }
 }
 @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){super.onRequestPermissionsResult(request,permissions,results);if(request==NOTIFICATIONS){showAndroidNoticeSettings();return;}if(request==LOCATION&&locationCallback!=null){boolean allowed=false;for(int r:results)if(r==PackageManager.PERMISSION_GRANTED)allowed=true;locationCallback.invoke(locationOrigin,allowed,false);locationCallback=null;}}
 private void error(String message){
  if(problem==null){problem=new LinearLayout(this);problem.setOrientation(1);problem.setGravity(Gravity.CENTER);problem.setPadding(dp(28),dp(28),dp(28),dp(28));problem.setBackgroundColor(webBackground());try(InputStream input=getAssets().open("app_logo.png")){ImageView image=new ImageView(this);image.setImageBitmap(BitmapFactory.decodeStream(input));image.setScaleType(ImageView.ScaleType.FIT_CENTER);problem.addView(image,new LinearLayout.LayoutParams(-1,dp(125)));}catch(Exception ignored){}
   TextView text=new TextView(this);text.setTag("message");text.setTextSize(17);text.setGravity(Gravity.CENTER);problem.addView(text);Button retry=new Button(this);retry.setText("Volver a intentar");problem.addView(retry);retry.setOnClickListener(new View.OnClickListener(){@Override public void onClick(View v){main.loadUrl(trusted(lastUrl)?lastUrl:startUrl());}});root.addView(problem,new FrameLayout.LayoutParams(-1,-1));}
  ((TextView)problem.findViewWithTag("message")).setText(message);problem.setVisibility(View.VISIBLE);progress.setVisibility(View.GONE);
 }
 private void toast(String text){Toast.makeText(this,text,Toast.LENGTH_LONG).show();}
 @Override public void onBackPressed(){if(popup!=null&&popup.isShowing()){popup.dismiss();return;}if(main!=null&&main.canGoBack())main.goBack();else super.onBackPressed();}
 @Override protected void onSaveInstanceState(Bundle out){super.onSaveInstanceState(out);main.saveState(out);}
 @Override protected void onResume(){super.onResume();if(main!=null){main.onResume();main.resumeTimers();}}
 @Override protected void onPause(){if(main!=null){CookieManager.getInstance().flush();main.onPause();main.pauseTimers();}super.onPause();}
 @Override protected void onDestroy(){if(fileCallback!=null)fileCallback.onReceiveValue(null);if(locationCallback!=null)locationCallback.invoke(locationOrigin,false,false);if(popup!=null)popup.dismiss();if(main!=null){root.removeView(main);main.destroy();}super.onDestroy();}
}
