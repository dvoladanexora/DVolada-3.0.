package hn.dvolada.app;
import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.content.SharedPreferences;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.security.MessageDigest;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.util.AtomicFile;
import org.json.JSONObject;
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
 private WebView web,printView; private PermissionRequest camera; private ValueCallback<Uri[]> chooser; private String pendingText; private TextToSpeech tts; private boolean ttsReady=false, listening=false; private String photoToken; private final Object databaseLock=new Object(); private final Object updateLock=new Object(); private volatile Release candidate; private boolean updateBusy=false; private int uiLoadGeneration=0; private boolean uiReady=false; private final Handler uiHandler=new Handler(Looper.getMainLooper());
 @Override public void onCreate(Bundle state){
 super.onCreate(state);getWindow().setStatusBarColor(0xff421683);getWindow().setNavigationBarColor(0xff421683);
 WebViewAssetLoader loader=new WebViewAssetLoader.Builder().addPathHandler("/assets/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
 web=new WebView(this);setContentView(web);
 WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(true);s.setMediaPlaybackRequiresUserGesture(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
 web.addJavascriptInterface(new Bridge(),"DvoladaAndroid");
 web.setWebViewClient(new WebViewClient(){
 @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){if(trusted(r.getUrl())){if("/assets/index.html".equals(r.getUrl().getPath())){WebResourceResponse patched=activeUiResponse();if(patched!=null)return patched;}return loader.shouldInterceptRequest(r.getUrl());}return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));}
 @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !trusted(r.getUrl());}});
 web.setWebChromeClient(new WebChromeClient(){
 @Override public void onPermissionRequest(PermissionRequest r){runOnUiThread(()->{if(!trusted(r.getOrigin())||!Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)){r.deny();return;}if(checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});else{if(camera!=null)camera.deny();camera=r;requestPermissions(new String[]{Manifest.permission.CAMERA},10);}});}
 @Override public void onPermissionRequestCanceled(PermissionRequest r){if(camera==r)camera=null;}
 @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> callback,FileChooserParams params){if(chooser!=null)chooser.onReceiveValue(null);chooser=callback;try{startActivityForResult(params.createIntent(),20);}catch(Exception e){chooser.onReceiveValue(null);chooser=null;}return true;}});
 tts=new TextToSpeech(this,status->{if(status==TextToSpeech.SUCCESS&&tts!=null){int lang=tts.setLanguage(new Locale("es","HN"));if(lang<0)lang=tts.setLanguage(new Locale("es"));ttsReady=lang>=0;}});
 loadUi();}
 private boolean trusted(Uri u){return u!=null&&"https".equals(u.getScheme())&&HOST.equals(u.getHost());}
 @Override public void onRequestPermissionsResult(int code,String[] p,int[] g){super.onRequestPermissionsResult(code,p,g);if(code==10&&camera!=null){if(g.length>0&&g[0]==PackageManager.PERMISSION_GRANTED)camera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});else camera.deny();camera=null;}}
 @Override protected void onActivityResult(int code,int result,Intent data){super.onActivityResult(code,result,data);if(code==40){listening=false;String value="",error="";if(result==RESULT_OK&&data!=null){ArrayList<String> answers=data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);if(answers!=null&&!answers.isEmpty())value=answers.get(0);}if(value.isEmpty())error="No se reconoció la voz. Intenta nuevamente.";doviSpeech(value,error);return;}if(code==50){String token=photoToken;photoToken=null;if(token!=null){if(result!=RESULT_OK||data==null||data.getData()==null){productPhoto(token,"");return;}Uri selected=data.getData();new Thread(()->{String photo=decodePhoto(selected);runOnUiThread(()->productPhoto(token,photo));}).start();}return;}if(code==20&&chooser!=null){chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));chooser=null;}if(code==30){String value=pendingText;pendingText=null;if(result==RESULT_OK&&data!=null&&value!=null){try(OutputStream out=getContentResolver().openOutputStream(data.getData())){if(out==null)throw new IOException();out.write(value.getBytes(StandardCharsets.UTF_8));toast("Archivo guardado");}catch(Exception e){toast("No se pudo guardar el archivo");}}}}
 private void toast(String s){Toast.makeText(this,s,Toast.LENGTH_SHORT).show();}
 private void doviSpeech(String value,String error){if(web!=null)web.evaluateJavascript("if(typeof receiveDoviSpeech==='function')receiveDoviSpeech("+JSONObject.quote(value)+","+JSONObject.quote(error)+")",null);}
 private void productPhoto(String token,String photo){if(web!=null)web.evaluateJavascript("if(typeof receiveProductPhoto==='function')receiveProductPhoto("+JSONObject.quote(token)+","+JSONObject.quote(photo)+")",null);}
 private String decodePhoto(Uri uri){Bitmap b=null,small=null;try{BitmapFactory.Options o=new BitmapFactory.Options();o.inJustDecodeBounds=true;try(InputStream input=getContentResolver().openInputStream(uri)){BitmapFactory.decodeStream(input,null,o);}if(o.outWidth<=0||o.outHeight<=0)return "";int sample=1;while(Math.max(o.outWidth,o.outHeight)/sample>720)sample*=2;o.inJustDecodeBounds=false;o.inSampleSize=sample;try(InputStream input=getContentResolver().openInputStream(uri)){b=BitmapFactory.decodeStream(input,null,o);}if(b==null)return "";float scale=Math.min(1f,360f/Math.max(b.getWidth(),b.getHeight()));small=Bitmap.createScaledBitmap(b,Math.max(1,Math.round(b.getWidth()*scale)),Math.max(1,Math.round(b.getHeight()*scale)),true);ByteArrayOutputStream output=new ByteArrayOutputStream();small.compress(Bitmap.CompressFormat.JPEG,72,output);return "data:image/jpeg;base64,"+Base64.encodeToString(output.toByteArray(),Base64.NO_WRAP);}catch(Exception e){return "";}finally{if(small!=null&&small!=b)small.recycle();if(b!=null)b.recycle();}}
 private AtomicFile dataFile(){return new AtomicFile(new File(getFilesDir(),"dvolada-data.json"));}

 private static final int NATIVE_VERSION=14, BASE_REVISION=1400;
 private static final String BASE_LABEL="1.4", SOURCE="https://raw.githubusercontent.com/dvoladanexora/DVolada-3.0./";
 private static final String MANIFEST_URL=SOURCE+"pulpe-go-updates/manifest.json";
 private static final int MAX_UI_BYTES=4000000;
 private SharedPreferences updates(){return getSharedPreferences("pulpe-go-updater",MODE_PRIVATE);}
 private static class Release {
 final int revision,minNative; final String label,commit,sha,notes;
 Release(JSONObject o)throws Exception{revision=o.getInt("revision");minNative=o.getInt("minNative");label=o.getString("label");commit=o.getString("commit");sha=o.getString("sha256");notes=o.optString("notes","");
 if(revision<BASE_REVISION||revision>100000000||minNative<14||minNative>1000000||!label.matches("[0-9]+\\.[0-9]+(\\.[0-9]+)?")||!commit.matches("[0-9a-f]{40}")||!sha.matches("[0-9a-f]{64}")||notes.length()>4000)throw new IOException("Manifiesto inválido");}
 JSONObject publicInfo()throws Exception{return new JSONObject().put("revision",revision).put("minNative",minNative).put("label",label).put("notes",notes);}
 }
 private int activeRevision(){return Math.max(BASE_REVISION,updates().getInt("activeRevision",BASE_REVISION));}
 private String activeLabel(){return updates().getString("activeLabel",BASE_LABEL);}
 private File uiFile(String digest){if(digest==null||!digest.matches("[0-9a-f]{64}"))throw new IllegalArgumentException("digest");return new File(getFilesDir(),"pulpe-ui-"+digest+".html");}
 private byte[] readLimited(InputStream in,int max)throws IOException{ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buf=new byte[8192];int n,total=0;while((n=in.read(buf))!=-1){total+=n;if(total>max)throw new IOException("Archivo demasiado grande");out.write(buf,0,n);}return out.toByteArray();}
 private byte[] fetchBytes(String address,int max)throws Exception{URL url=new URL(address);if(!"https".equals(url.getProtocol())||!"raw.githubusercontent.com".equals(url.getHost()))throw new IOException("Servidor no autorizado");HttpsURLConnection conn=(HttpsURLConnection)url.openConnection();conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(15000);conn.setReadTimeout(20000);conn.setUseCaches(false);conn.setRequestProperty("Accept","application/octet-stream");try{if(conn.getResponseCode()!=200)throw new IOException("Servidor HTTP "+conn.getResponseCode());try(InputStream in=conn.getInputStream()){return readLimited(in,max);}}finally{conn.disconnect();}}
 private String sha256(byte[] bytes)throws Exception{byte[] d=MessageDigest.getInstance("SHA-256").digest(bytes);StringBuilder s=new StringBuilder();for(byte v:d)s.append(String.format(Locale.ROOT,"%02x",v&255));return s.toString();}
 private boolean verified(File file,String digest){try{if(!file.isFile()||file.length()>MAX_UI_BYTES)return false;try(InputStream in=new FileInputStream(file)){return sha256(readLimited(in,MAX_UI_BYTES)).equals(digest);}}catch(Exception e){return false;}}
 private void atomicWrite(File file,byte[] bytes)throws IOException{AtomicFile a=new AtomicFile(file);FileOutputStream out=null;try{out=a.startWrite();out.write(bytes);a.finishWrite(out);}catch(IOException e){if(out!=null)a.failWrite(out);throw e;}}
 private WebResourceResponse activeUiResponse(){synchronized(updateLock){try{String digest=updates().getString("activeSha","");if(digest.isEmpty())return null;File file=uiFile(digest);if(!verified(file,digest))return null;return new WebResourceResponse("text/html","UTF-8",new FileInputStream(file));}catch(Exception e){return null;}}}
 private void loadUi(){if(web==null)return;uiReady=false;int g=++uiLoadGeneration;web.clearCache(false);web.loadUrl(HOME+"?revision="+activeRevision()+"&load="+g);uiHandler.postDelayed(()->{if(web!=null&&g==uiLoadGeneration&&!uiReady&&activeRevision()>BASE_REVISION){synchronized(updateLock){updates().edit().putInt("suppressedRevision",activeRevision()).remove("activeSha").remove("activeRevision").remove("activeLabel").remove("previousSha").remove("previousRevision").remove("previousLabel").commit();}toast("Se recuperó la interfaz original; tus datos se conservaron.");loadUi();}},18000);}
 private void sendUpdate(String kind,String message,Release release,boolean staged){try{JSONObject data=new JSONObject().put("kind",kind).put("message",message).put("staged",staged).put("suppressed",release!=null&&release.revision==updates().getInt("suppressedRevision",-1));if(release!=null)data.put("remote",release.publicInfo());String json=data.toString();runOnUiThread(()->{updateBusy=false;if(web!=null)web.evaluateJavascript("if(typeof updateEvent==='function')updateEvent("+json+")",null);});}catch(Exception e){runOnUiThread(()->{updateBusy=false;toast("No se pudo comunicar el estado de actualización");});}}
 private void checkRemote(){runOnUiThread(()->{if(updateBusy)return;updateBusy=true;new Thread(()->{try{Release r=new Release(new JSONObject(new String(fetchBytes(MANIFEST_URL,16000),StandardCharsets.UTF_8)));candidate=r;boolean staged=r.minNative<=NATIVE_VERSION&&verified(uiFile(r.sha),r.sha);sendUpdate("checked","",r,staged);}catch(Exception e){sendUpdate("error","No se pudo comprobar la versión. Revisa internet; tu aplicación sigue disponible.",null,false);}}).start();});}
 private void downloadRemote(){runOnUiThread(()->{if(updateBusy)return;Release r=candidate;if(r==null||r.revision<=activeRevision()||r.minNative>NATIVE_VERSION){sendUpdate("error","No hay una versión compatible para descargar.",null,false);return;}updateBusy=true;new Thread(()->{try{File file=uiFile(r.sha);if(!verified(file,r.sha)){byte[] bytes=fetchBytes(SOURCE+r.commit+"/app/src/main/assets/index.html",MAX_UI_BYTES);if(!sha256(bytes).equals(r.sha))throw new IOException("Integridad incorrecta");String text=new String(bytes,StandardCharsets.UTF_8);if(!text.contains("initializeUpdater")||!text.contains("DvoladaAndroid")||!text.contains("</html>"))throw new IOException("Paquete incompatible");atomicWrite(file,bytes);}sendUpdate("downloaded","",r,true);}catch(Exception e){sendUpdate("error","No se pudo verificar o descargar la actualización. No se modificó tu versión.",null,false);}}).start();});}
 private void backupBeforeUpdate()throws Exception{synchronized(databaseLock){File source=dataFile().getBaseFile();if(!source.exists())throw new IOException("No hay datos guardados");atomicWrite(new File(getFilesDir(),"dvolada-preupdate-backup.json"),dataFile().readFully());}}
 private void activateRemote(){runOnUiThread(()->{if(updateBusy)return;Release r=candidate;if(r==null||r.revision<=activeRevision()||r.minNative>NATIVE_VERSION||!verified(uiFile(r.sha),r.sha)){sendUpdate("error","Actualización no verificada.",null,false);return;}updateBusy=true;new Thread(()->{try{backupBeforeUpdate();synchronized(updateLock){SharedPreferences p=updates();if(!p.edit().putString("previousSha",p.getString("activeSha","")).putInt("previousRevision",activeRevision()).putString("previousLabel",activeLabel()).putString("activeSha",r.sha).putInt("activeRevision",r.revision).putString("activeLabel",r.label).remove("suppressedRevision").commit())throw new IOException("No se pudo activar");}runOnUiThread(()->{updateBusy=false;toast("Actualización "+r.label+" aplicada");loadUi();});}catch(Exception e){sendUpdate("error","No se pudo guardar el respaldo o activar la actualización. Intenta nuevamente.",null,false);}}).start();});}
 private void rollbackRemote(){runOnUiThread(()->{if(updateBusy)return;SharedPreferences p=updates();if(!p.contains("previousRevision")){sendUpdate("error","No hay una versión anterior.",null,false);return;}updateBusy=true;new Thread(()->{try{backupBeforeUpdate();synchronized(updateLock){int rev=p.getInt("previousRevision",BASE_REVISION),current=activeRevision();String sha=p.getString("previousSha",""),label=p.getString("previousLabel",BASE_LABEL);if(!sha.isEmpty()&&!verified(uiFile(sha),sha))throw new IOException("Versión anterior no válida");if(!p.edit().putInt("activeRevision",rev).putString("activeSha",sha).putString("activeLabel",label).putInt("suppressedRevision",current).remove("previousRevision").remove("previousSha").remove("previousLabel").commit())throw new IOException("No se pudo restaurar");}runOnUiThread(()->{updateBusy=false;toast("Versión anterior restaurada; datos conservados");loadUi();});}catch(Exception e){sendUpdate("error","No se pudo restaurar la versión anterior. Los datos no se modificaron.",null,false);}}).start();});}
 private String updaterInfo(){try{return new JSONObject().put("installed",activeRevision()).put("label",activeLabel()).put("native",NATIVE_VERSION).put("previous",updates().getString("previousLabel","")).toString();}catch(Exception e){return "{}";}}
 public class Bridge{
 @JavascriptInterface public String updateInfo(){return updaterInfo();}
 @JavascriptInterface public void checkUpdate(){checkRemote();}
 @JavascriptInterface public void downloadUpdate(){downloadRemote();}
 @JavascriptInterface public void applyUpdate(){activateRemote();}
 @JavascriptInterface public void rollbackUpdate(){rollbackRemote();}
 @JavascriptInterface public void uiReady(){runOnUiThread(()->{uiReady=true;});}

 @JavascriptInterface public String readDatabase(){synchronized(databaseLock){try{return new String(dataFile().readFully(),StandardCharsets.UTF_8);}catch(FileNotFoundException e){return "";}catch(Exception e){return "INVALID_LOCAL_DATA";}}}
 @JavascriptInterface public boolean writeDatabase(String value){if(value==null||value.length()>50000000)return false;synchronized(databaseLock){AtomicFile f=dataFile();FileOutputStream out=null;try{out=f.startWrite();out.write(value.getBytes(StandardCharsets.UTF_8));f.finishWrite(out);return true;}catch(Exception e){if(out!=null)f.failWrite(out);return false;}}}
 @JavascriptInterface public void pickPhoto(String token){runOnUiThread(()->{if(photoToken!=null)return;photoToken=token;Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("image/*");try{startActivityForResult(i,50);}catch(Exception e){photoToken=null;productPhoto(token,"");}});}
 @JavascriptInterface public void listen(){runOnUiThread(()->{if(listening)return;if(tts!=null)tts.stop();Intent i=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);i.putExtra(RecognizerIntent.EXTRA_LANGUAGE,"es-HN");i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1);i.putExtra(RecognizerIntent.EXTRA_PROMPT,"Habla con Dovi");try{listening=true;startActivityForResult(i,40);}catch(Exception e){listening=false;doviSpeech("","No hay un servicio de reconocimiento de voz disponible. Escribe tu consulta.");}});}
 @JavascriptInterface public void speak(String value){runOnUiThread(()->{if(ttsReady&&tts!=null)tts.speak(value,TextToSpeech.QUEUE_FLUSH,null,"dovi");else toast("Activa una voz en español en los ajustes del teléfono");});}
 @JavascriptInterface public void stopSpeaking(){runOnUiThread(()->{if(tts!=null)tts.stop();});}

 @JavascriptInterface public String decode(String frame){if(frame==null||frame.length()>2500000)return "";Bitmap b=null;try{byte[] bytes=Base64.decode(frame,Base64.DEFAULT);b=BitmapFactory.decodeByteArray(bytes,0,bytes.length);if(b==null||b.getWidth()*((long)b.getHeight())>2000000)return "";int w=b.getWidth(),h=b.getHeight();int[] p=new int[w*h];b.getPixels(p,0,w,0,0,w,h);RGBLuminanceSource src=new RGBLuminanceSource(w,h,p);return new MultiFormatReader().decode(new BinaryBitmap(new HybridBinarizer(src))).getText();}catch(Exception e){return "";}finally{if(b!=null)b.recycle();}}
 @JavascriptInterface public void openExternal(String url){runOnUiThread(()->{try{Uri u=Uri.parse(url);if("https".equals(u.getScheme())&&"wa.me".equals(u.getHost()))startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception e){toast("No se pudo abrir WhatsApp");}});}
 @JavascriptInterface public void saveFile(String name,String value,String mime){runOnUiThread(()->{if(pendingText!=null){toast("Ya hay una descarga en curso");return;}pendingText=value;Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType(mime.split(";")[0]);i.putExtra(Intent.EXTRA_TITLE,name);try{startActivityForResult(i,30);}catch(Exception e){pendingText=null;toast("No se pudo abrir el selector de archivos");}});}
 @JavascriptInterface public void printDocument(String html){runOnUiThread(()->{if(printView!=null)printView.destroy();printView=new WebView(MainActivity.this);printView.getSettings().setJavaScriptEnabled(false);printView.getSettings().setBlockNetworkLoads(true);printView.setWebViewClient(new WebViewClient(){boolean done=false;@Override public void onPageFinished(WebView v,String url){if(done)return;done=true;PrintManager pm=(PrintManager)getSystemService(PRINT_SERVICE);pm.print("Dvolada",v.createPrintDocumentAdapter("Dvolada"),null);}});printView.loadDataWithBaseURL(HOME,html,"text/html","UTF-8",null);});}}
 @Override public void onBackPressed(){web.evaluateJavascript("(function(){if(document.getElementById('modalroot').innerHTML){closeModal();return true;}if(typeof page!=='undefined'&&page!=='inicio'){go('inicio');return true;}return false;})()",r->{if(!"true".equals(r))super.onBackPressed();});}
 @Override protected void onPause(){super.onPause();if(web!=null)web.evaluateJavascript("if(typeof stopRapid==='function')stopRapid();if(typeof stopCamera==='function')stopCamera();",null);}
 @Override protected void onDestroy(){uiHandler.removeCallbacksAndMessages(null);if(tts!=null){tts.stop();tts.shutdown();}if(web!=null){web.destroy();web=null;}if(printView!=null)printView.destroy();super.onDestroy();}
}