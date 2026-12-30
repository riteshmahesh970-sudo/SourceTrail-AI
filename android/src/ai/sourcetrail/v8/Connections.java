package ai.sourcetrail.v8;

import android.accounts.AccountManager;
import android.app.Activity;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.provider.CalendarContract;
import android.provider.Settings;
import java.util.*;
import org.json.*;

/** System-owned account and app selection. No account credentials enter the WebView. */
final class Connections {
    static final int ACCOUNT=85;
    static final String EMAIL="email", CHAT="chat", PAY="upi", CAL="calendar";
    static final List<String> kinds=Arrays.asList(EMAIL,CHAT,PAY,CAL);
    private final Activity host;
    private final SharedPreferences saved;
    Connections(Activity activity) {
        host=activity;
        saved=host.getSharedPreferences("connections",0);
    }
    private Intent sample(String kind) {
        if(EMAIL.equals(kind))return new Intent(Intent.ACTION_SENDTO,Uri.parse("mailto:"));
        if(CHAT.equals(kind))return new Intent(Intent.ACTION_VIEW,Uri.parse("https://wa.me/"));
        if(PAY.equals(kind))return new Intent(Intent.ACTION_VIEW,Uri.parse("upi://pay"));
        return new Intent(Intent.ACTION_INSERT,CalendarContract.Events.CONTENT_URI);
    }
    private Map<String,String> available(String kind){
        Map<String,String> result=new LinkedHashMap<>();
        PackageManager pm=host.getPackageManager();
        for(ResolveInfo candidate:pm.queryIntentActivities(sample(kind),PackageManager.MATCH_DEFAULT_ONLY)){
            ActivityInfo info=candidate.activityInfo;
            if(info==null||!info.exported||!info.enabled)continue;
            String id=info.packageName;
            if(CHAT.equals(kind)&&!id.equals("com.whatsapp")&&!id.equals("com.whatsapp.w4b"))continue;
            result.put(id,String.valueOf(info.applicationInfo.loadLabel(pm)));
            if(result.size()==32)break;
        }
        return result;
    }
    JSONObject status()throws JSONException{
        JSONObject s=new JSONObject();
        for(String kind:kinds){
            JSONArray apps=new JSONArray();
            for(Map.Entry<String,String> a:available(kind).entrySet()){
                apps.put(new JSONObject().put("id",a.getKey()).put("label",a.getValue()));
            }
            s.put(kind,new JSONObject().put("apps",apps).put("selected",saved.getString(kind,"")));
        }
        String email=saved.getString("address","");
        s.put("address",email);
        s.put("flash",host.getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_FLASH));
        s.put("camera",host.checkSelfPermission(android.Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED);
        s.put("notifications",Alarm.allowed(host));
        return s;
    }
    String choose(String kind,String id){
        if(!kinds.contains(kind))return "blocked";
        if(id.isEmpty()){saved.edit().remove(kind).apply();return "ok";}
        if(!available(kind).containsKey(id))return "unavailable";
        saved.edit().putString(kind,id).apply();
        return "ok";
    }
    Intent destination(Intent action,String kind){
        String id=saved.getString(kind,"");
        if(!id.isEmpty()){
            if(!available(kind).containsKey(id))throw new IllegalStateException("Choose another app");
            action.setPackage(id);
        }
        return action;
    }
    String pick(){
        Intent picker=AccountManager.newChooseAccountIntent(null,null,new String[]{"com.google"},
           "Select the email address for your own agenda drafts.",null,null,null);
        host.startActivityForResult(picker,ACCOUNT);
        return "ok";
    }
    boolean account(Intent data){
        if(data==null||!"com.google".equals(data.getStringExtra(AccountManager.KEY_ACCOUNT_TYPE)))return false;
        String email=data.getStringExtra(AccountManager.KEY_ACCOUNT_NAME);
        if(email==null||email.length()>200||!email.matches("[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}"))return false;
        saved.edit().putString("address",email).apply();
        return true;
    }
    void forget(){saved.edit().remove("address").apply();}
    boolean clear(){return saved.edit().clear().commit();}
    Intent calendar(JSONObject fields)throws JSONException{
        String label=fields.getString("title");
        long start=fields.getLong("start"),end=fields.getLong("end");
        if(label.isEmpty()||label.length()>300||start<=0||end<=start||end-start>86400000L)
            throw new IllegalArgumentException();
        return destination(sample(CAL).putExtra(CalendarContract.Events.TITLE,label)
            .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME,start)
            .putExtra(CalendarContract.EXTRA_EVENT_END_TIME,end),CAL);
    }
    Intent settings(){
        return new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+host.getPackageName()));
    }
}
