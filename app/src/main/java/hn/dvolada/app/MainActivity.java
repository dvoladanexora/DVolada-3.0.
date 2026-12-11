package hn.dvolada.app;
import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintManager;
import android.util.Base64;
import android.webkit.*;
import android.widget.Toast;
import androidx.webkit.WebViewAssetLoader;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
public class MainActivity extends Activity {
 private static final String HOST="appassets.androidplatform.net", HOME="https://"+HOST+"/assets/index.html";
 private WebView web,printView; private PermissionRequest camera; private ValueCallback<Uri[]> chooser; private String pendingText;
 @Override public void onCreate(Bundle state){
 super.onCreate(state);getWindow().setStatusBarColor(0xff421683);getWindow().setNavigationBarColor(0xff421683);
 WebViewAssetLoader loader=new WebViewAssetLoader.Builder().addPathHandler("/assets/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
 web=new WebView(this);setContentView(web);
 WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMediaPlaybackRequiresUserGesture(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
 web.addJavascriptInterface(new Bridge(),"DvoladaAndroid");
 web.setWebViewClient(new WebViewClient(){
 @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){if(trusted(r.getUrl()))return loader.shouldInterceptRequest(r.getUrl());return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));}
 @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !trusted(r.getUrl());}});
 web.setWebChromeClient(new WebChromeClient(){
 @Override public void onPermissionRequest(PermissionRequest r){runOnUiThread(()->{if(!trusted(r.getOrigin())||!Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)){r.deny();return;}if(checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});else{if(camera!=null)camera.deny();camera=r;requestPermissions(new String[]{Manifest.permission.CAMERA},10);}});}
 @Override public void onPermissionRequestCanceled(PermissionRequest r){if(camera==r)camera=null;}
 @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> callback,FileChooserParams params){if(chooser!=null)chooser.onReceiveValue(null);chooser=callback;try{startActivityForResult(params.createIntent(),20);}catch(Exception e){chooser.onReceiveValue(null);chooser=null;}return true;}});
 web.loadUrl(HOME);}
 private boolean trusted(Uri u){return u!=null&&"https".equals(u.getScheme())&&HOST.equals(u.getHost());}
 @Override public void onRequestPermissionsResult(int code,String[] p,int[] g){super.onRequestPermissionsResult(code,p,g);if(code==10&&camera!=null){if(g.length>0&&g[0]==PackageManager.PERMISSION_GRANTED)camera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});else camera.deny();camera=null;}}
 @Override protected void onActivityResult(int code,int result,Intent data){super.onActivityResult(code,result,data);if(code==20&&chooser!=null){chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));chooser=null;}if(code==30){String value=pendingText;pendingText=null;if(result==RESULT_OK&&data!=null&&value!=null){try(OutputStream out=getContentResolver().openOutputStream(data.getData())){if(out==null)throw new IOException();out.write(value.getBytes(StandardCharsets.UTF_8));toast("Archivo guardado");}catch(Exception e){toast("No se pudo guardar el archivo");}}}}
 private void toast(String s){Toast.makeText(this,s,Toast.LENGTH_SHORT).show();}
 public class Bridge{
 @JavascriptInterface public String decode(String frame){if(frame==null||frame.length()>2500000)return "";Bitmap b=null;try{byte[] bytes=Base64.decode(frame,Base64.DEFAULT);b=BitmapFactory.decodeByteArray(bytes,0,bytes.length);if(b==null||b.getWidth()*((long)b.getHeight())>2000000)return "";int w=b.getWidth(),h=b.getHeight();int[] p=new int[w*h];b.getPixels(p,0,w,0,0,w,h);RGBLuminanceSource src=new RGBLuminanceSource(w,h,p);return new MultiFormatReader().decode(new BinaryBitmap(new HybridBinarizer(src))).getText();}catch(Exception e){return "";}finally{if(b!=null)b.recycle();}}
 @JavascriptInterface public void openExternal(String url){runOnUiThread(()->{try{Uri u=Uri.parse(url);if("https".equals(u.getScheme())&&"wa.me".equals(u.getHost()))startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception e){toast("No se pudo abrir WhatsApp");}});}
 @JavascriptInterface public void saveFile(String name,String value,String mime){runOnUiThread(()->{if(pendingText!=null){toast("Ya hay una descarga en curso");return;}pendingText=value;Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType(mime.split(";")[0]);i.putExtra(Intent.EXTRA_TITLE,name);try{startActivityForResult(i,30);}catch(Exception e){pendingText=null;toast("No se pudo abrir el selector de archivos");}});}
 @JavascriptInterface public void printDocument(String html){runOnUiThread(()->{if(printView!=null)printView.destroy();printView=new WebView(MainActivity.this);printView.getSettings().setJavaScriptEnabled(false);printView.getSettings().setBlockNetworkLoads(true);printView.setWebViewClient(new WebViewClient(){boolean done=false;@Override public void onPageFinished(WebView v,String url){if(done)return;done=true;PrintManager pm=(PrintManager)getSystemService(PRINT_SERVICE);pm.print("Dvolada",v.createPrintDocumentAdapter("Dvolada"),null);}});printView.loadDataWithBaseURL(HOME,html,"text/html","UTF-8",null);});}}
 @Override public void onBackPressed(){web.evaluateJavascript("(function(){if(document.getElementById('modalroot').innerHTML){closeModal();return true;}if(typeof page!=='undefined'&&page!=='inicio'){go('inicio');return true;}return false;})()",r->{if(!"true".equals(r))super.onBackPressed();});}
 @Override protected void onPause(){super.onPause();if(web!=null)web.evaluateJavascript("if(typeof stopRapid==='function')stopRapid();if(typeof stopCamera==='function')stopCamera();",null);}
 @Override protected void onDestroy(){if(web!=null)web.destroy();if(printView!=null)printView.destroy();super.onDestroy();}
}