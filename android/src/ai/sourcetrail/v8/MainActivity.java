package ai.sourcetrail.v8;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.hardware.camera2.*;
import android.net.Uri;
import android.os.*;
import android.provider.*;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.LocalTime;
import java.util.*;
import org.json.*;

public final class MainActivity extends Activity {
    private static final String ORIGIN="https://appassets.androidplatform.net/";
    private WebView web;
    private Connections links;
    private String pendingTime;
    private static final int NOTICE=21, FLASH=22;
    private TextToSpeech tts;
    private boolean ttsReady;
    private byte[] pendingFile;
    private ValueCallback<Uri[]> picked;

    private static boolean trusted(String raw){
        Uri u=Uri.parse(raw);
        return "https".equals(u.getScheme())&&"appassets.androidplatform.net".equals(u.getAuthority())&&"/".equals(u.getPath());
    }
    private String launch(Intent intent){
        try{startActivity(intent);return "ok";}catch(Exception e){return "unavailable";}
    }
    private String open(String target){
        Uri uri=Uri.parse(target);
        String scheme=uri.getScheme();
        if("mailto".equals(scheme))return launch(links.destination(new Intent(Intent.ACTION_SENDTO,uri),Connections.EMAIL));

        if("https".equals(scheme)&&"wa.me".equals(uri.getAuthority()))
            return launch(links.destination(new Intent(Intent.ACTION_VIEW,uri),Connections.CHAT));
        if("https".equals(scheme)&&uri.getHost()!=null&&uri.getUserInfo()==null)return launch(new Intent(Intent.ACTION_VIEW,uri));
        return "blocked";
    }
    private String control(JSONObject req)throws Exception{
        switch(req.getString("label")){
            case "Clock":return launch(new Intent(AlarmClock.ACTION_SHOW_ALARMS));
            case "Wi-Fi":return launch(new Intent(Settings.ACTION_WIFI_SETTINGS));
            case "Bluetooth":return launch(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS));
            case "Settings":return launch(new Intent(Settings.ACTION_SETTINGS));
            case "Camera":return launch(new Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA));
            case "Calendar":return launch(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN,Intent.CATEGORY_APP_CALENDAR));
            case "Calculator":return launch(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN,Intent.CATEGORY_APP_CALCULATOR));
            case "Maps":
                String destination=req.getString("where");
                String r=launch(new Intent(Intent.ACTION_VIEW,Uri.parse("geo:0,0?q="+Uri.encode(destination))));
                return r.equals("ok")?r:open("https://www.google.com/maps/search/?api=1&query="+Uri.encode(destination));
            case "Timer":
                int m=req.getInt("minutes");
                if(m<1||m>720)return "blocked";
                return launch(new Intent(AlarmClock.ACTION_SET_TIMER).putExtra(AlarmClock.EXTRA_LENGTH,m*60)
                    .putExtra(AlarmClock.EXTRA_MESSAGE,"SourceTrail").putExtra(AlarmClock.EXTRA_SKIP_UI,false));
            case "Flashlight on":
            case "Flashlight off":
                if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED){
                    requestPermissions(new String[]{Manifest.permission.CAMERA},20);return "permission";
                }
                CameraManager manager=getSystemService(CameraManager.class);
                for(String id:manager.getCameraIdList()){
                    if(Boolean.TRUE.equals(manager.getCameraCharacteristics(id).get(CameraCharacteristics.FLASH_INFO_AVAILABLE))){
                        manager.setTorchMode(id,req.getString("label").endsWith(" on"));return "ok";
                    }
                }
                return "unavailable";
            default:return "blocked";
        }
    }
    private String pay(JSONObject req)throws Exception{
        Uri uri=Uri.parse(req.getString("url"));
        String ref=req.getString("ref");
        if(!"upi".equals(uri.getScheme())||!"pay".equals(uri.getAuthority())||!ref.matches("[A-Za-z0-9]{12,35}")||
           !ref.equals(uri.getQueryParameter("tr"))||!"INR".equals(uri.getQueryParameter("cu"))||
           !uri.getQueryParameter("pa").matches("[A-Za-z0-9._-]{2,80}@[A-Za-z0-9.-]{2,40}")||
           !uri.getQueryParameter("am").matches("[0-9]{1,9}[.][0-9]{2}"))return "blocked";
        for(String key:new String[]{"pa","pn","tr","am","cu","tn"})if(uri.getQueryParameters(key).size()!=1)return "blocked";
        SharedPreferences results=getSharedPreferences("return",0);
        long since=results.getLong("started",0);
        if(results.contains("pending")&&System.currentTimeMillis()-since<120000L)return "busy";
        if(!results.edit().clear().putString("pending",ref).putLong("started",System.currentTimeMillis()).commit())return "unavailable";
        try{
            startActivityForResult(links.destination(new Intent(Intent.ACTION_VIEW,uri),Connections.PAY),13);
            return "ok";
        }catch(RuntimeException e){
            results.edit().clear().apply();return "unavailable";
        }
    }
    private String dispatch(JSONObject req)throws Exception{
        SharedPreferences p=Alarm.prefs(this);
        switch(req.getString("action")){
            case "connections":return links.status().toString();
            case "chooseApp":return links.choose(req.getString("kind"),req.getString("id"));
            case "chooseAccount":return links.pick();
            case "forgetAccount":links.forget();return "ok";
            case "clearConnections":return links.clear()?"ok":"unavailable";
            case "appSettings":return launch(links.settings());
            case "calendarEdit":return launch(links.calendar(req));
            case "allowFlash":
                if(checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED)return "ok";
                requestPermissions(new String[]{Manifest.permission.CAMERA},FLASH);return "permission";
            case "device":return control(req);
            case "pay":return pay(req);
            case "result":return getSharedPreferences("return",0).getString("outcome","{}");
            case "consume":
                SharedPreferences results=getSharedPreferences("return",0);
                if(req.getString("ref").equals(new JSONObject(results.getString("outcome","{}")).optString("ref")))results.edit().clear().apply();
                return "ok";
            case "agenda":
                if(!p.getBoolean("enabled",false))return "off";
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                   .setType("text/plain").putExtra(Intent.EXTRA_TITLE,"SourceTrail-today.txt")
                   .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION),14);
                return "ok";
            case "writeAgenda":exportAgenda();return "ok";
            case "stopAgenda":Agenda.forget(this);return "ok";
            case "testAlert":
                if(!p.getBoolean("enabled",false)||!Alarm.allowed(this))return "off";
                Alarm.deliver(this,new Schedule.Next(System.currentTimeMillis(),"SourceTrail test","Reminders are enabled. No payment or booking was made."),false);
                return "ok";
            case "repair":
                Alarm.repair(this,false);
                return p.getBoolean("enabled",false)?"ok":"off";
            case "open":return open(req.getString("url"));
            case "voice":
                startActivityForResult(new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE,req.getString("language"))
                    .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true),10);
                return "ok";
            case "speak":
                if(!ttsReady||tts.setLanguage(Locale.forLanguageTag(req.getString("language")))<0)return "unavailable";
                return tts.speak(req.getString("line"),TextToSpeech.QUEUE_FLUSH,null,"briefing")==TextToSpeech.SUCCESS?"ok":"unavailable";
            case "status":return new JSONObject().put("enabled",p.getBoolean("enabled",false)&&Alarm.allowed(this)).put("time",p.getString("time","08:00")).put("due",p.getLong("due",0)).put("last",p.getLong("last",0)).put("late",p.getInt("late",0)).put("support",p.getBoolean("support",false)).put("agenda",p.contains("file")).put("agendaProblem",p.getBoolean("agendaProblem",false)).put("exported",p.getLong("exported",0)).toString();
            case "enable":
                if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
                    pendingTime=LocalTime.parse(req.getString("time")).toString();
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},NOTICE);
                    return "permission";
                }
                if(!Alarm.allowed(this)){launch(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));return "permission";}
                String clock=LocalTime.parse(req.getString("time")).toString();
                Alarm.update(this,"time",clock);return "ok";
            case "sync":
                if(!p.getBoolean("enabled",false))return "off";
                if(!Alarm.allowed(this)){Alarm.stop(this);return "off";}
                if(req.getJSONArray("tasks").length()>500)return "blocked";
                Alarm.update(this,"data",req.toString());return "ok";
            case "disable":pendingTime=null;Alarm.stop(this);return "ok";
            case "save":
                String name=req.getString("name");
                if(pendingFile!=null||!name.matches("[a-zA-Z0-9_ .-]{1,130}"))return "blocked";
                byte[] bytes=Base64.decode(req.getString("data"),Base64.DEFAULT);
                if(bytes.length>4000000)return "blocked";
                String mime=name.endsWith(".zip")?"application/zip":name.endsWith(".ics")?"text/calendar":name.endsWith(".html")?"text/html":name.endsWith(".json")?"application/json":"text/plain";
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE,name),11);
                pendingFile=bytes;return "ok";
            default:return "blocked";
        }
    }
    private void event(String key,String value){
        if(web==null)return;
        String json=JSONObject.quote(value).replace("\u2028","\\u2028").replace("\u2029","\\u2029");
        web.evaluateJavascript("window.dispatchEvent(new CustomEvent('st-native',{detail:{"+key+":"+json+"}}))",null);
    }
    @Override protected void onCreate(Bundle saved){
        super.onCreate(saved);
        links=new Connections(this);
        tts=new TextToSpeech(this,status->ttsReady=(status==TextToSpeech.SUCCESS));
        web=new WebView(this);
        web.setBackgroundColor(Color.rgb(8,18,23));
        if(Build.VERSION.SDK_INT>=35)web.setOnApplyWindowInsetsListener((v,i)->{
            android.graphics.Insets a=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
            v.setPadding(a.left,a.top,a.right,a.bottom);return i;
        });
        setContentView(web);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);settings.setSupportMultipleWindows(true);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest request){
                if(trusted(request.getUrl().toString()))return false;
                if(request.isForMainFrame()&&request.hasGesture())open(request.getUrl().toString());
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onJsPrompt(WebView v,String url,String message,String input,JsPromptResult result){
                if(!"sourcetrail-v8".equals(message))return false;
                String answer="blocked";
                try{
                    if(trusted(url)&&input!=null&&input.length()<=6000000)answer=dispatch(new JSONObject(input));
                }catch(Exception ignored){answer="unavailable";}
                result.confirm(answer);return true;
            }
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){
                if(picked!=null)picked.onReceiveValue(null);
                picked=cb;
                try{
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"),12);
                }catch(Exception ex){picked=null;cb.onReceiveValue(null);}
                return true;
            }
        });
        try(InputStream in=getAssets().open("index.html");ByteArrayOutputStream b=new ByteArrayOutputStream()){
            byte[] buf=new byte[16384];int n;
            while((n=in.read(buf))>0)b.write(buf,0,n);
            web.loadDataWithBaseURL(ORIGIN,new String(b.toByteArray(),StandardCharsets.UTF_8),"text/html","UTF-8",null);
        }catch(IOException ex){finish();}
    }
    private void exportAgenda(){
        new Thread(()->{
            boolean ok=Agenda.refresh(this,true);
            runOnUiThread(()->event("message",ok?"Agenda written.":"Please choose a writable document again."));
        },"Agenda export").start();
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] decisions){
        super.onRequestPermissionsResult(request,permissions,decisions);
        boolean ok=decisions.length>0&&decisions[0]==PackageManager.PERMISSION_GRANTED;
        if(request==NOTICE){
            String time=pendingTime;
            pendingTime=null;
            if(ok&&time!=null&&Alarm.allowed(this)){
                try{Alarm.update(this,"time",time);event("enabled","now");}
                catch(Exception e){Alarm.stop(this);event("message","Could not start reminders. Try enabling alerts again.");}
            }else event("message",ok?"Tap Enable alerts to choose your schedule.":"Notifications are off. You can continue without alerts.");
        }else if(request==FLASH||request==20){
            event("message",ok?"Flashlight permission granted.":"Flashlight permission remains off.");
        }
        event("refresh","permissions");
    }
    @Override protected void onResume(){
        super.onResume();
        try{Alarm.repair(this,false);}catch(Exception ignored){}
        event("refresh","resumed");
    }
    @Override public void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code==Connections.ACCOUNT){
            boolean chosen=false;
            try{chosen=result==RESULT_OK&&links.account(data);}catch(Exception ignored){}
            event("message",chosen?"Address saved for agenda drafts.":"No new email address selected.");
            event("refresh","accounts");return;
        }
        if(code==13){
            SharedPreferences results=getSharedPreferences("return",0);
            String ref=results.getString("pending","");
            if(ref.isEmpty())return;
            try{
                String raw=data==null?null:data.getStringExtra("response");
                String status=PaymentReply.parse(ref,result==RESULT_OK,raw);
                String outcome=new JSONObject().put("ref",ref).put("status",status).toString();
                results.edit().clear().putString("outcome",outcome).apply();
                event("payment","ready");
            }catch(Exception e){results.edit().clear().apply();}
            return;
        }
        Uri target=result==RESULT_OK&&data!=null?data.getData():null;
        if(target!=null&&!"content".equals(target.getScheme()))target=null;
        if(code==14){
            if(target!=null)try{
                Agenda.attach(this,target);
                exportAgenda();
            }catch(RuntimeException problem){event("message","Choose a document that supports ongoing access.");}
            return;
        }
        if(code==10){
            ArrayList<String> list=result==RESULT_OK&&data!=null?data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS):null;
            if(list!=null&&!list.isEmpty())event("text",list.get(0));else event("message","Voice input canceled.");
        }
        if(code==11){
            if(target!=null&&pendingFile!=null){
                try(OutputStream out=getContentResolver().openOutputStream(target,"wt")){
                    out.write(pendingFile);Toast.makeText(this,"File saved",Toast.LENGTH_SHORT).show();
                }catch(Exception ex){Toast.makeText(this,"Could not save file",Toast.LENGTH_LONG).show();}
            }
            pendingFile=null;
        }
        if(code==12&&picked!=null){
            picked.onReceiveValue(target==null?null:new Uri[]{target});picked=null;
        }
    }
    @Override protected void onDestroy(){
        if(tts!=null)tts.shutdown();
        if(web!=null){web.destroy();web=null;}
        super.onDestroy();
    }
}
