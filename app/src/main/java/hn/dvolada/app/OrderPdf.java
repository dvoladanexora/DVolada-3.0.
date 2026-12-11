package hn.dvolada.app;
import android.content.Context;
import android.graphics.*;
import android.graphics.pdf.PdfDocument;
import org.json.*;
import java.io.*;
import java.util.*;
import java.text.*;
final class OrderPdf {
 static final int PURPLE=0xff6325b9, INK=0xff21192e, LIGHT=0xffeee6fa, GRAY=0xff635c70;
 final PdfDocument doc=new PdfDocument(); final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG); Canvas canvas; PdfDocument.Page page; float y; int pageNum=0; final Context context; final JSONObject settings,order;
 OrderPdf(Context c,JSONObject s,JSONObject o){context=c;settings=s;order=o;}
 static void write(Context context,JSONObject settings,JSONObject order,File out)throws Exception{
 String address=order.optString("deliveryAddress","").trim();if(address.isEmpty())address=settings.optString("address","").trim();if(address.isEmpty())throw new IOException("Dirección requerida");
 OrderPdf pdf=new OrderPdf(context,settings,order);try{pdf.generate(address);try(OutputStream stream=new FileOutputStream(out)){pdf.doc.writeTo(stream);}}finally{pdf.doc.close();}
 }
 void text(String s,float x,float yy,float size,int color,boolean bold){p.setColor(color);p.setTextSize(size);p.setTypeface(Typeface.create("sans-serif",bold?Typeface.BOLD:Typeface.NORMAL));canvas.drawText(s,x,yy,p);}
 void rect(float a,float b,float c,float d,int color){p.setColor(color);canvas.drawRect(a,b,c,d,p);}
 List<String> wrap(String value,float width,float size,boolean bold){p.setTextSize(size);p.setTypeface(Typeface.create("sans-serif",bold?Typeface.BOLD:Typeface.NORMAL));List<String> lines=new ArrayList<>();String s=value==null?"":value.replaceAll("[\\r\\n\\t]+"," ").trim();if(s.length()>1200)s=s.substring(0,1200);while(!s.isEmpty()){int n=p.breakText(s,true,width,null);if(n<1)n=1;if(n<s.length()){int split=s.lastIndexOf(' ',n-1);if(split>0)n=split;}lines.add(s.substring(0,n));s=s.substring(n).trim();}if(lines.isEmpty())lines.add("");return lines;}
 void startPage(){page=doc.startPage(new PdfDocument.PageInfo.Builder(612,792,++pageNum).create());canvas=page.getCanvas();canvas.drawColor(Color.WHITE);Bitmap logo=BitmapFactory.decodeResource(context.getResources(),R.drawable.dvolada_brand_mark);if(logo!=null){canvas.drawBitmap(logo,null,new RectF(40,34,95,89),p);logo.recycle();}text("Dvolada",107,58,26,PURPLE,true);text("Pulpe Go · Nexora System",108,78,11,GRAY,false);text("Pedido a proveedor",40,118,24,INK,true);rect(40,130,572,158,LIGHT);text(order.optString("number","Pedido"),51,149,14,PURPLE,true);y=180;for(String line:wrap("Proveedor: "+order.optString("supplierName","Sin asignar"),525,12,true)){text(line,40,y,12,INK,true);y+=15;}for(String line:wrap("Negocio: "+settings.optString("name",""),525,12,false)){text(line,40,y,12,INK,false);y+=15;}String date=order.optString("date","");try{SimpleDateFormat source=new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",Locale.US);source.setTimeZone(TimeZone.getTimeZone("UTC"));SimpleDateFormat local=new SimpleDateFormat("dd/MM/yyyy HH:mm",new Locale("es","HN"));date=local.format(source.parse(date));}catch(Exception ignored){}text("Fecha: "+date,40,y,11,GRAY,false);y+=24;}
 void header(){rect(40,y,572,y+26,LIGHT);text("Producto solicitado",48,y+17,11,PURPLE,true);text("Cantidad",496,y+17,11,PURPLE,true);y+=26;}
 void finishPage(){text("Documento de pedido para proveedor",40,757,10,GRAY,false);text("Página "+pageNum,515,757,10,GRAY,false);doc.finishPage(page);}
 void generate(String address)throws Exception{startPage();header();JSONArray items=order.getJSONArray("items");for(int i=0;i<items.length();i++){JSONObject x=items.getJSONObject(i);List<String> lines=wrap(x.optString("name","Producto"),430,12,false);float height=Math.max(28,lines.size()*15+12);if(y+height>710){finishPage();startPage();header();}if(i%2==0)rect(40,y,572,y+height,0xfff8f6fc);float yy=y+16;for(String line:lines){text(line,48,yy,12,INK,false);yy+=15;}String qty=String.format(Locale.US,"%.2f",x.getDouble("qty")).replaceAll("\\.?0+$","");text(qty,496,y+16,12,INK,true);y+=height;}List<String> loc=wrap(address,500,12,false);float height=42+loc.size()*15;if(y+height>725){finishPage();startPage();}y+=12;rect(40,y,572,y+height,LIGHT);text("Ubicación de entrega",52,y+19,13,PURPLE,true);float yy=y+38;for(String line:loc){text(line,52,yy,12,INK,false);yy+=15;}finishPage();}
}