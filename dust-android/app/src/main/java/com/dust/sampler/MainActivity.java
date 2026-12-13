package com.dust.sampler;
import android.app.Activity;
import android.os.Bundle;
import android.os.Environment;
import android.net.Uri;
import android.content.ContentValues;
import android.provider.MediaStore;
import android.webkit.*;
import android.util.Base64;
import android.text.Html;
import android.widget.Toast;
import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.*;
import java.util.zip.*;

public class MainActivity extends Activity {
 final Map<String,String> audio=Collections.synchronizedMap(new LinkedHashMap<String,String>(384,.75f,true){@Override protected boolean removeEldestEntry(Map.Entry<String,String> e){return size()>384;}});
 final int LIMIT=12*1024*1024;
 WebView web;
 @Override public void onCreate(Bundle b){
  super.onCreate(b);
  web=new WebView(this);setContentView(web);
  web.setBackgroundColor(0xff171816);
  getWindow().setStatusBarColor(0xff171816);getWindow().setNavigationBarColor(0xff171816);
  WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  web.addJavascriptInterface(new Exporter(),"DustAndroid");
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    Uri u=r.getUrl();if(!"dust.local".equals(u.getHost())||!"https".equals(u.getScheme()))return reply("text/plain",403,new byte[0]);
    try{
     if("/".equals(u.getPath()))return new WebResourceResponse("text/html","UTF-8",getAssets().open("index.html"));
     if("/fx.js".equals(u.getPath()))return new WebResourceResponse("application/javascript","UTF-8",getAssets().open("fx.js"));
     if("/skin.js".equals(u.getPath()))return new WebResourceResponse("application/javascript","UTF-8",getAssets().open("skin.js"));
     if("/health.js".equals(u.getPath()))return new WebResourceResponse("application/javascript","UTF-8",getAssets().open("health.js"));
     if("/search".equals(u.getPath()))return reply("application/json",200,search(u.getQueryParameter("q"),u.getQueryParameter("mode")).toString().getBytes(StandardCharsets.UTF_8));
     if(u.getPath()!=null&&u.getPath().startsWith("/audio/")){String url=audio.get(u.getPath().substring(7));if(url!=null)return reply("application/octet-stream",200,get(url,LIMIT));}
     return reply("text/plain",404,new byte[0]);
    }catch(Exception e){return reply("text/plain",502,e.toString().getBytes(StandardCharsets.UTF_8));}
   }
  });web.loadUrl("https://dust.local/");
 }
 WebResourceResponse reply(String mime,int status,byte[] bytes){return new WebResourceResponse(mime,mime.startsWith("text/")||mime.equals("application/json")?"UTF-8":null,status,status==200?"OK":status==403?"Forbidden":status==404?"Not Found":"Bad Gateway",Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(bytes));}
 static String enc(String s){return Uri.encode(s);}
 boolean allowed(URL u){String h=u.getHost().toLowerCase(Locale.ROOT);return "https".equals(u.getProtocol())&&(h.equals("commons.wikimedia.org")||h.equals("upload.wikimedia.org")||h.equals("archive.org")||h.endsWith(".archive.org")||h.equals("citizen-dj.labs.loc.gov")||h.equals("s3.amazonaws.com")||h.endsWith(".s3.amazonaws.com"));}
 byte[] get(String url,int limit)throws Exception{
  URL u=new URL(url);for(int i=0;i<6;i++){
   if(!allowed(u))throw new IOException("Unapproved source");
   HttpURLConnection c=(HttpURLConnection)u.openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(12000);c.setReadTimeout(18000);c.setRequestProperty("User-Agent","DUSTSampler/0.7 (personal audio discovery)");
   try{int code=c.getResponseCode();if(code>=300&&code<400){u=new URL(u,c.getHeaderField("Location"));continue;}if(code!=200)throw new IOException("HTTP "+code);if(c.getContentLengthLong()>limit)throw new IOException("File too large");
    try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] buf=new byte[16384];int n;while((n=in.read(buf))!=-1){if(out.size()+n>limit)throw new IOException("File too large");out.write(buf,0,n);}return out.toByteArray();}
   }finally{c.disconnect();}
  }throw new IOException("Redirect limit");
 }
 JSONObject json(String url)throws Exception{return new JSONObject(new String(get(url,8*1024*1024),StandardCharsets.UTF_8));}
 static String clean(String s){return Html.fromHtml(s,Html.FROM_HTML_MODE_LEGACY).toString().trim();}
 static String val(JSONObject x,String k){JSONObject y=x.optJSONObject(k);return y==null?"":y.optString("value");}
 static String rights(String s){String x=s.toLowerCase(Locale.ROOT);if(x.matches(".*(by-nc|by-nd|by-sa|noncommercial|non-commercial|no derivatives|sharealike).*"))return "";if(x.contains("publicdomain/zero")||x.startsWith("cc0"))return "CC0";if(x.contains("publicdomain/mark")||x.equals("public domain"))return "Public domain (source label)";if(x.contains("licenses/by/")||x.matches("cc by( [0-9.]+)?"))return "CC BY";return "";}
 void add(List<JSONObject> list,String title,String author,String license,String licenseUrl,String url,String page,String provider)throws Exception{
  if(!allowed(new URL(url)))return;String id=UUID.nameUUIDFromBytes(url.getBytes(StandardCharsets.UTF_8)).toString();list.add(new JSONObject().put("id",id).put("title",clean(title)).put("author",clean(author)).put("license",license).put("licenseUrl",licenseUrl).put("source",page).put("provider",provider).put("url",url));
 }
 void commons(String q,List<JSONObject> list)throws Exception{
  JSONObject j=json("https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch="+enc(q+" filetype:audio")+"&gsrnamespace=6&gsrlimit=30&prop=imageinfo&iiprop=url%7Csize%7Cmime%7Cextmetadata&iiextmetadatafilter=LicenseShortName%7CLicenseUrl%7CArtist&format=json&formatversion=2");
  JSONObject query=j.optJSONObject("query");if(query==null)return;JSONArray pages=query.optJSONArray("pages");if(pages==null)return;
  for(int n=0;n<pages.length();n++){JSONObject p=pages.getJSONObject(n);JSONArray aa=p.optJSONArray("imageinfo");if(aa==null||aa.length()==0)continue;JSONObject a=aa.getJSONObject(0),m=a.optJSONObject("extmetadata");if(m==null)continue;String lu=val(m,"LicenseUrl"),l=rights(lu);if(l.isEmpty())l=rights(val(m,"LicenseShortName"));if(l.isEmpty()||a.optLong("size",LIMIT+1)>LIMIT)continue;String mime=a.optString("mime");if(!mime.startsWith("audio/")&&!mime.equals("application/ogg"))continue;
   add(list,p.optString("title").replaceFirst("^File:",""),val(m,"Artist"),l,lu,a.getString("url"),a.optString("descriptionurl"),"Wikimedia Commons");
  }
 }
 void archive(String q,List<JSONObject> list)throws Exception{
  String filter="(licenseurl:*creativecommons.org/publicdomain/zero* OR licenseurl:*creativecommons.org/publicdomain/mark* OR licenseurl:*creativecommons.org/licenses/by/*)";
  JSONObject r=json("https://archive.org/advancedsearch.php?q="+enc("mediatype:audio AND ("+q.replaceAll("[^a-zA-Z0-9 ]"," ") +") AND "+filter)+"&fl%5B%5D=identifier&rows=40&output=json");
  JSONArray docs=r.getJSONObject("response").getJSONArray("docs");List<String> ids=new ArrayList<>();for(int i=0;i<docs.length();i++)ids.add(docs.getJSONObject(i).getString("identifier"));Collections.shuffle(ids);
  for(String id:ids.subList(0,Math.min(3,ids.size())))try{
   JSONObject d=json("https://archive.org/metadata/"+enc(id)),m=d.getJSONObject("metadata");String lu=m.optString("licenseurl");if(m.optJSONArray("licenseurl")!=null)lu=m.getJSONArray("licenseurl").optString(0);String l=rights(lu);if(l.isEmpty()||m.optString("access-restricted-item").equalsIgnoreCase("true"))continue;
   JSONArray fs=d.getJSONArray("files");int found=0;for(int i=0;i<fs.length()&&found<3;i++){JSONObject f=fs.getJSONObject(i);String name=f.optString("name");long z=f.optLong("size");if(z<10000||z>LIMIT||f.optString("private").equalsIgnoreCase("true")||!name.toLowerCase(Locale.ROOT).matches(".*\\.(mp3|wav|ogg|m4a|flac)$"))continue;
    add(list,m.optString("title",id)+" / "+name,m.optString("creator"),l,lu,"https://archive.org/download/"+enc(id)+"/"+Uri.encode(name,"/"),"https://archive.org/details/"+enc(id),"Internet Archive");found++;
   }
  }catch(Exception ignored){}
 }
 void citizen(String q,String mode,List<JSONObject> list)throws Exception{
  String[] slugs=mode.endsWith("archive")?new String[]{"loc-tony-schwartz","loc-national-screening-room"}:new String[]{"loc-fma","loc-jukebox-jazz","loc-jukebox-blues","loc-jukebox-popular"};
  String slug=slugs[new Random().nextInt(slugs.length)],page="https://citizen-dj.labs.loc.gov/"+slug+"/use/";
  String html=new String(get(page,8*1024*1024),StandardCharsets.UTF_8);
  Matcher m=Pattern.compile("(?is)<h4\\b[^>]*>(.*?)</h4>(.*?)(?=<h4\\b|$)").matcher(html);List<JSONObject> matches=new ArrayList<>();
  while(m.find()){String title=clean(m.group(1));Matcher a=Pattern.compile("(?is)<a\\b[^>]*href\\s*=\\s*['\"]([^'\"]+)['\"][^>]*>(.*?)</a>").matcher(m.group(2));
   while(a.find()){String url=clean(a.group(1));if(clean(a.group(2)).equalsIgnoreCase("download")&&url.contains("s3.amazonaws.com")&&url.matches("(?i).*\\.(mp3|wav|ogg)(\\?.*)?$"))add(matches,title,"See collection/item","Citizen DJ free-to-use (check item rights)",page,url,page,"Citizen DJ / Library of Congress");}
  }
  Collections.shuffle(matches);for(JSONObject x:matches){for(String word:q.toLowerCase(Locale.ROOT).split(" ")){if(x.optString("title").toLowerCase(Locale.ROOT).contains(word)){list.add(x);break;}}}
  if(list.isEmpty()&&!mode.startsWith("theme_"))list.addAll(matches.subList(0,Math.min(10,matches.size())));
 }
 JSONObject search(String q,String mode)throws Exception{
  if(q==null||q.isEmpty())q="jazz";if(mode==null)mode="boom";q=q.substring(0,Math.min(q.length(),100));
  List<JSONObject> list=new ArrayList<>();JSONArray errors=new JSONArray();
  try{commons(q,list);}catch(Exception e){errors.put("Commons: "+e.getMessage());}
  try{if(list.size()<12)archive(q,list);}catch(Exception e){errors.put("Archive: "+e.getMessage());}
  try{if(list.size()<5)citizen(q,mode,list);}catch(Exception e){errors.put("Citizen DJ: "+e.getMessage());}
  Collections.shuffle(list);JSONArray out=new JSONArray();Set<String> seen=new HashSet<>();for(JSONObject x:list){if(seen.add(x.getString("id"))){out.put(x);audio.put(x.getString("id"),x.getString("url"));}if(out.length()>=30)break;}
  return new JSONObject().put("items",out).put("errors",errors);
 }
 public class Exporter {
  Uri uri;OutputStream stream;ZipOutputStream zip;
  Uri create(String name,String mime)throws Exception{ContentValues c=new ContentValues();c.put(MediaStore.Downloads.DISPLAY_NAME,name);c.put(MediaStore.Downloads.MIME_TYPE,mime);c.put(MediaStore.Downloads.RELATIVE_PATH,Environment.DIRECTORY_DOWNLOADS+"/DUST");c.put(MediaStore.Downloads.IS_PENDING,1);Uri u=getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI,c);if(u==null)throw new IOException("Cannot create export");return u;}
  void publish(Uri u){ContentValues c=new ContentValues();c.put(MediaStore.Downloads.IS_PENDING,0);getContentResolver().update(u,c,null,null);runOnUiThread(()->Toast.makeText(MainActivity.this,"Saved to Downloads/DUST",Toast.LENGTH_LONG).show());}
  @JavascriptInterface public synchronized String save(String name,String data){Uri u=null;try{if(!name.matches("DUST_[A-Za-z0-9_.-]+\\.wav"))throw new IOException("Invalid name");u=create(name,"audio/wav");try(OutputStream o=getContentResolver().openOutputStream(u)){o.write(Base64.decode(data,Base64.DEFAULT));}publish(u);return "OK";}catch(Exception e){if(u!=null)getContentResolver().delete(u,null,null);return e.toString();}}
  @JavascriptInterface public synchronized String begin(String name){cancel();try{if(!name.matches("DUST_[A-Za-z0-9_.-]+\\.zip"))throw new IOException("Invalid name");uri=create(name,"application/zip");stream=getContentResolver().openOutputStream(uri);zip=new ZipOutputStream(stream);return "OK";}catch(Exception e){cancel();return e.toString();}}
  @JavascriptInterface public synchronized String add(String name,String data){try{if(zip==null||!name.matches("[A-Za-z0-9_.-]+"))throw new IOException("Invalid entry");zip.putNextEntry(new ZipEntry(name));zip.write(Base64.decode(data,Base64.DEFAULT));zip.closeEntry();return "OK";}catch(Exception e){cancel();return e.toString();}}
  @JavascriptInterface public synchronized String finish(){try{if(zip==null||uri==null)throw new IOException("No ZIP");zip.close();zip=null;stream=null;publish(uri);uri=null;return "OK";}catch(Exception e){cancel();return e.toString();}}
  @JavascriptInterface public synchronized void cancel(){try{if(zip!=null)zip.close();else if(stream!=null)stream.close();}catch(Exception ignored){}zip=null;stream=null;if(uri!=null){try{getContentResolver().delete(uri,null,null);}catch(Exception ignored){}uri=null;}}
 }
}
